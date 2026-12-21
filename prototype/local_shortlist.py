"""Offline shortlist routing. Each tool reports exactly which text it consumed."""
import json,re
from pathlib import Path
from functools import lru_cache
from typing import TypedDict
from agents import function_tool
from agents.tool_context import ToolContext
from google.adk.tools.function_tool import FunctionTool
from neuro_san.interfaces.coded_tool import CodedTool
from langgraph.graph import StateGraph,START,END
from map_planner import categories,skill_terms

class State(TypedDict,total=False):
    query:str
    skills_plan:dict
    time_plan:dict
    events_plan:dict
    result:dict

def phrases(text,terms):
    # Match multiword names before their shorter components.
    pattern=r'(?<!\w)(?:'+'|'.join(re.escape(k) for k in sorted(terms,key=len,reverse=True))+r')(?!\w)'
    return [(terms[m.group().casefold()],m.span()) for m in re.finditer(pattern,text,re.I)]

def only(matches,default):
    values={x for x,_ in matches}
    if len(values)>1:raise ValueError()
    return next(iter(values),default)

catalogs=tuple(Path(__file__).with_name('assets')/f for f in ('roles.json','employers.json','jobs.json'))

@lru_cache(maxsize=2)
def employer_names(stamps):
    names={}
    for path in catalogs:
        try:
            data=json.loads(path.read_text('utf8'))
            rows=data['jobs'] if isinstance(data,dict) else data
            for row in rows:
                name=row.get('company') or row.get('name')
                if isinstance(name,str) and 2<=len(name)<=100:names[name.casefold()]=name
        except (OSError,ValueError,TypeError,AttributeError,KeyError):continue
    return names

def job_terms(q):
    stamps=tuple(p.stat().st_mtime_ns if p.is_file() else None for p in catalogs)
    names=employer_names(stamps)
    employers=phrases(q,names) if names else []
    text=list(q)
    for _,(a,b) in employers:text[a:b]=' '*(b-a)
    titles=[(m[0],m.span()) for m in re.finditer(
        r'\b(?:(?:front[ -]?end|back[ -]?end|mobile(?: app)?|app|software|web|data|digital marketing|implementation|product|platform) )?(?:developer|engineer|designer|analyst|scientist|executive|consultant|manager|trainee)s?\b',''.join(text))]
    for _,(a,b) in titles:text[a:b]=' '*(b-a)
    fields={}
    if employers:fields['employer']=only(employers,'')
    if titles:fields['title']=only(titles,'').removesuffix('s')
    return ''.join(text),fields,[span for _,span in employers+titles]

class ProfileFilters(CodedTool):
    def __init__(self,cities):
        self.cities={c.casefold():c for c in cities}
        self.cities.update(vizag='Visakhapatnam',bangalore='Bengaluru')
        self.skills=skill_terms

    def invoke(self,args,sly_data):
        q,fields,job_spans=job_terms(args['query'])
        cities=phrases(q,self.cities)
        tags=phrases(q,self.skills)
        arrangements=phrases(q,{'remote':'Remote','hybrid':'Hybrid','on-site':'On-site','onsite':'On-site','on site':'On-site','field-based':'Field'})
        connectors={q[left[1]:right[0]].strip() for (_,left),(_,right) in zip(tags,tags[1:])}
        require_all=bool(connectors & {'and','&','+'})
        if require_all and 'or' in connectors:raise ValueError()
        joins=[(left[1],right[0]) for (_,left),(_,right) in zip(tags,tags[1:]) if q[left[1]:right[0]].strip() in ('&','+')]
        years=[(int(m[1]) if m[1] else 0,m.span()) for m in re.finditer(
            r'\b(?:(\d+)\s*(?:years?|yrs?)(?: of experience)?|entry[- ]level|freshers?|beginners?)\b',q)]
        values=list(dict.fromkeys(s for s,_ in tags))
        experience=only(years,-1)
        if len(values)>5 or experience>80:raise ValueError()
        result=dict(city=only(cities,''),skills=values,years=experience,spans=[span for _,span in cities+tags+years+arrangements]+joins+job_spans,**fields)
        if require_all:result['allSkills']=True
        if arrangements:result['workMode']=only(arrangements,'')
        return result

def event_filters(query:str)->dict:
    """Extract event type, horizon and attendance without invoking a model."""
    names={name.casefold()+ending:name for name in categories if name!='Job' for ending in ('','s')}
    names.update({'coding contest':'Competition','coding contests':'Competition','contests':'Competition','contest':'Competition'})
    kinds=phrases(query,names)
    modes=phrases(query,{'online':'online','virtual':'online','in-person':'in person','in person':'in person'})
    days=[(int(m[1])*(7 if m[2].startswith('week') else 1),m.span()) for m in re.finditer(
        r'\b(?:next\s+)?(\d+)\s*(days?|weeks?)\b',query)]
    if days and not 1<=only(days,0)<=365:raise ValueError()
    selected=list(dict.fromkeys(name for name,_ in kinds))
    result=dict(category=selected[0] if len(selected)==1 else '',mode=only(modes,'any'),days=only(days,0),spans=[s for _,s in kinds+modes+days])
    if len(selected)>1:result['categories']=selected
    return result

@function_tool(failure_error_function=None)
def project_budget(query:str)->dict:
    """Calculate a project time limit in whole minutes."""
    found=[]
    for m in re.finditer(r'\b(?:(under|less than|up to|within|max)\s+)?(\d+(?:\.\d+)?|an?|one|two|three)\s*[- ]?(hours?|hrs?|h|minutes?|mins?|m)\b',query):
        n=float({'a':1,'an':1,'one':1,'two':2,'three':3}.get(m[2],m[2]))
        value=n*(60 if m[3].startswith('h') else 1)
        if not value.is_integer():raise ValueError()
        value=int(value)-int(m[1] in ('under','less than'))
        if not 1<=value<=10080:raise ValueError()
        found.append((value,m.span()))
    return dict(minutes=only(found,0),spans=[s for _,s in found])

def workflow(cities):
    profile=ProfileFilters(cities)
    events=FunctionTool(func=event_filters)
    async def timings(state):
        args=json.dumps({'query':state['query']})
        ctx=ToolContext(context=None,tool_name='project_budget',tool_call_id='local',tool_arguments=args)
        return {'time_plan':await project_budget.on_invoke_tool(ctx,args)}
    async def schedule(state):
        return {'events_plan':await events.run_async(args={'query':state['query']},tool_context=None)}
    def merge(state):
        text=list(state['query'])
        result={}
        for k in ('skills_plan','time_plan','events_plan'):
            part=state[k]
            for a,b in part['spans']:text[a:b]=' '*(b-a)
            result.update({key:v for key,v in part.items() if key!='spans'})
        rest=re.sub(r'\b(?:please|find|show|me|search|for|the|next|in|near|and|or|with|of|jobs?|roles?|positions?|careers?|hiring|openings?|at|from|as|a|an|projects?|tasks?|events?|volunteer|experience|available|have|i|my|to|up)\b',' ',''.join(text))
        query=state['query']
        roles=bool(result.get('title') or result.get('employer') or re.search(r'\b(?:jobs?|roles?|positions?|careers?|hiring|openings?)\b',query))
        events=bool(result['category'] or result.get('categories') or re.search(r'\bevents?\b',query))
        projects=bool(re.search(r'\b(?:projects?|tasks?)\b',query))
        if re.search(r'[^\s,.;:!?]',rest) or not (roles or events or projects or any(state[k]['spans'] for k in ('skills_plan','time_plan','events_plan'))):
            raise ValueError()
        if result['minutes'] and events and not projects:raise ValueError()
        if roles and not events and not projects:
            result['rolesOnly']=True
        elif 0<sum([roles,events,projects])<3:
            result['kinds']=[k for k,on in zip(('roles','events','projects'),(roles,events,projects)) if on]
        return {'result':result}
    graph=StateGraph(State)
    graph.add_node('profile',lambda state:{'skills_plan':profile.invoke(state,{})})
    graph.add_node('schedule',schedule)
    graph.add_node('timings',timings)
    for name in ('profile','schedule','timings'):graph.add_edge(START,name)
    graph.add_node('merge',merge)
    graph.add_edge(['profile','schedule','timings'],'merge')
    graph.add_edge('merge',END)
    return graph.compile()
