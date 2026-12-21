"""Optional SDK imports and workflows, initialized outside the map listener."""
import asyncio,json,re
from pathlib import Path
from map_planner import interpret,categories
from scout import scout,navigate_india,event_search,project_search,shortlist
from local_shortlist import workflow as shortlist_graph,phrases,skill_terms
from typing import TypedDict
from agents import function_tool, set_tracing_disabled
from agents.tool_context import ToolContext
from google.adk.tools.function_tool import FunctionTool
from neuro_san.interfaces.coded_tool import CodedTool
from langgraph.graph import StateGraph, START, END

set_tracing_disabled(True)
cities=json.loads(Path(__file__).with_name('assets').joinpath('hubs.json').read_text('utf8'))

local_graph=shortlist_graph(cities)

async def offline_shortlist(q):
    if not 1<=len(q.strip())<=200:raise ValueError()
    return (await local_graph.ainvoke({'query':q.casefold()}))['result']

class State(TypedDict, total=False):
    query:str
    city:str
    skill:str
    view:str

class CityResolver(CodedTool):
    def invoke(self,args,sly_data):
        q=args['query'].casefold().replace('bangalore','bengaluru').replace('vizag','visakhapatnam')
        hits=[c for c in cities if re.search(r'(?<!\w)'+re.escape(c.casefold())+r'(?!\w)',q)]
        if len(hits)!=1: raise ValueError('Choose one city')
        return {'city':hits[0]}

def destination(query:str)->str:
    """Choose the destination for this map request."""
    return 'careers' if re.search(r'career|jobs?|hiring|startup|compan',query,re.I) else 'projects'

@function_tool(failure_error_function=None)
def extract_skill(query:str)->str:
    """Identify a supported skill filter without guessing."""
    hits={s for s,_ in phrases(re.sub(r'\bgo\s+to\b','',query,flags=re.I),skill_terms)}
    if len(hits)>1:raise ValueError('Choose one skill')
    return next(iter(hits),'')

resolver=CityResolver()
router=FunctionTool(func=destination)
async def route(s):
    return {'view':await router.run_async(args={'query':s['query']},tool_context=None)}
async def filter_skill(s):
    args=json.dumps({'query':s['query']})
    ctx=ToolContext(context=None,tool_name='extract_skill',tool_call_id='local',tool_arguments=args)
    return {'skill':await extract_skill.on_invoke_tool(ctx,args)}
graph=StateGraph(State)
graph.add_node('resolve',lambda s:resolver.invoke(s,{}))
graph.add_node('route',route)
graph.add_node('filter',filter_skill)
graph.add_edge(START,'resolve')
graph.add_edge('resolve','route')
graph.add_edge('route','filter')
graph.add_edge('filter',END)
workflow=graph.compile()

async def plan(q):
    category=next((c for c in categories if re.search(r'\b'+re.escape(c)+r's?\b',q,re.I)),'')
    if category and re.search(r'\b(online|remote|virtual)\b',q,re.I):
        return {'city':'Online','category':category}
    state=await workflow.ainvoke({'query':q})
    return {k:state[k] for k in ('city','view','skill') if k in state}|{'category':category}


async def dispatch(path,q):
    if path=='/local-shortlist':return await asyncio.wait_for(offline_shortlist(q),4)
    jobs={'/plan':plan,'/shortlist':shortlist,'/event-search':event_search,
          '/project-search':project_search,'/navigate':navigate_india}
    if path in jobs:work=jobs[path](q)
    elif path=='/scout':work=scout(q,cities)
    elif path in ('/openai','/gemini'):work=interpret(q,path[1:],cities)
    else:raise ValueError()
    return await asyncio.wait_for(work,25)
