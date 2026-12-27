"""Bounded read-only agent. Tool results are rendered from local source records."""
import json
from pathlib import Path
from typing import Literal
from agents import Agent, Runner, ModelSettings, OpenAIResponsesModel, function_tool
from openai import AsyncOpenAI
from map_planner import credential,reserve
from agent_catalog import categories

from datetime import datetime,timezone,timedelta
assets=Path(__file__).with_name('assets')
themes=['Machine Learning/AI','Beginner Friendly','Web','Gaming','Productivity','AR/VR','DevOps','Social Good','Education','Databases','Enterprise','IoT','Voice skills','Communication','Open Ended']

async def event_search(query):
    reserve()
    plans=[]
    @function_tool
    def filter_events(category:str,theme:str,max_minutes:int,next_days:int,weekends_only:bool)->str:
        """Build filters for public events. Use empty strings and zero for unspecified constraints."""
        if category not in ['',*categories] or theme not in ['',*themes]:raise ValueError()
        if not 0<=max_minutes<=10080 or not 0<=next_days<=365:raise ValueError()
        plans.append(dict(category=category,theme=theme,maxMinutes=max_minutes,days=next_days,weekends=weekends_only))
        return 'Apply on device'
    async with AsyncOpenAI(api_key=credential('openai'),timeout=23,max_retries=0) as client:
        agent=Agent(name='EventFinder',model=OpenAIResponsesModel(model='gpt-6.3-astra',openai_client=client),
            instructions=('Call filter_events once. Use only explicit constraints. Coding contests are Competition. '
            'Category options: '+', '.join(categories)+'. Theme options: '+', '.join(themes)+
            '. Convert duration limits to minutes and date horizons to days. Do not infer a duration from a horizon. '
            'For unsupported themes do not claim a match. Only the filters in the tool are supported.'),
            tools=[filter_events],tool_use_behavior='stop_on_first_tool',
            model_settings=ModelSettings(store=False,max_tokens=500,tool_choice='required',parallel_tool_calls=False))
        await Runner.run(agent,query,max_turns=1)
    if len(plans)!=1 or not any(plans[0].values()):raise ValueError()
    return plans[0]
def current_roles():
    now=datetime.now(timezone.utc)
    rows=json.loads((assets/'roles.json').read_text('utf8'))
    result=[dict(r,id='curated-'+str(i)) for i,r in enumerate(rows)]
    try:
        pages=json.loads((assets/'employers.json').read_text('utf8'))
        for page in pages:
            if timedelta()<=now-datetime.fromisoformat(page['checked'])<timedelta(days=7):
                result.extend(page['jobs'])
    except (OSError,ValueError,KeyError,TypeError):pass
    try:
        feed=json.loads((assets/'jobs.json').read_text('utf8'))
        if now-datetime.fromisoformat(feed['checked'])<timedelta(days=1):
            result.extend(r for r in feed['jobs'] if timedelta()<=now-datetime.fromisoformat(r['checked'])<timedelta(days=1) and (not r['deadline'] or datetime.fromisoformat(r['deadline'])>now))
    except (OSError,ValueError,KeyError):pass
    return result

async def navigate_india(query):
    from india import lookup
    reserve()
    evidence=[]
    @function_tool
    def search_india(place:str,state:str,radius_km:int)->str:
        """Lookup an Indian place, optional state or union territory name, and requested search radius."""
        regions={name.casefold():code for code,name,_,_ in lookup({})['regions']}
        if state and state.casefold() not in regions:raise ValueError()
        if not 1<=radius_km<=500 or len(place)<2:raise ValueError()
        rows=lookup({'term':place,'region':regions.get(state.casefold(),'')})['places']
        evidence.append(dict(places=rows,radius=radius_km,place=place,state=state))
        return str(len(rows))
    async with AsyncOpenAI(api_key=credential('openai'),timeout=23,max_retries=0) as client:
        agent=Agent(name='IndiaNavigator',model=OpenAIResponsesModel(model='gpt-6.3-astra',openai_client=client),
            instructions=('Use search_india once. Extract the requested Indian locality and search radius. '
            'Translate to a canonical English place name. If no radius is specified use 50 km. '
            'Only use the state if the user explicitly specified it, otherwise empty string.'),
            tools=[search_india],tool_use_behavior='stop_on_first_tool',
            model_settings=ModelSettings(store=False,max_tokens=500,tool_choice='required',parallel_tool_calls=False))
        await Runner.run(agent,query,max_turns=1)
    if len(evidence)!=1:raise ValueError()
    return evidence[0]

async def scout(query,cities):
    reserve()
    roles=current_roles()
    evidence=[]
    @function_tool
    def find_roles(locations:list[str],skill:str,years:int)->str:
        """Search employer listings. Pass zero cities for all cities, empty skill if absent,
        years -1 if unknown or 0 for beginners. Use canonical city and skill spellings."""
        if any(c not in cities for c in locations) or len(locations)>4 or not -1<=years<=80:
            raise ValueError()
        if len(skill)>40:raise ValueError()
        checked=[(i,r) for i,r in enumerate(roles) if not locations or r['city'] in locations]
        matches=[]
        for i,r in checked:
            if skill and skill.lower() not in [s.lower() for s in r['skills']]:continue
            if years>=0 and (not r['years'] or years<r['years'][0] or
                               (r['years'][1] is not None and years>r['years'][1])):continue
            matches.append(r['id'])
        evidence.append(dict(checked=len(checked),matches=matches,locations=locations,skill=skill,years=years))
        return json.dumps(matches)
    async with AsyncOpenAI(api_key=credential('openai'),timeout=23,max_retries=0) as client:
        agent=Agent(name='CareerScout',model=OpenAIResponsesModel(model='gpt-6.3-astra',openai_client=client),
            instructions=('Use find_roles once. Extract only explicit user constraints from the request. '
            'Interpret Vizag as Visakhapatnam. Never replace unknown cities with an empty list. '
            'If no supported city is named but a region is given, use the matching cities in the region. '
            'Cities: '+', '.join(cities)+'. Skills: '+', '.join(sorted({s for r in roles for s in r['skills']}))),
            tools=[find_roles],tool_use_behavior='stop_on_first_tool',
            model_settings=ModelSettings(store=False,max_tokens=600,tool_choice='required',parallel_tool_calls=False))
        await Runner.run(agent,query,max_turns=1)
    if len(evidence)!=1:raise ValueError()
    return evidence[0]

async def project_search(query):
    reserve()
    plans=[]
    @function_tool
    def match_projects(skills:list[str],minutes:int,city:str)->str:
        """Filter by any named skill, maximum available minutes and optional city."""
        if len(skills)>5 or not 0<=minutes<=10080 or len(city)>80 or any(not s.strip() or len(s)>50 for s in skills):
            raise ValueError()
        plans.append(dict(skills=[s.strip() for s in skills],minutes=minutes,city=city.strip()))
        return 'Ready'
    async with AsyncOpenAI(api_key=credential('openai'),timeout=23,max_retries=0) as client:
        agent=Agent(name='ProjectMatcher',model=OpenAIResponsesModel(model='gpt-6.3-astra',openai_client=client),
            instructions=('Call match_projects once. Extract only explicit constraints. Use [] for unspecified skills, '
            '0 for unspecified time, empty string for unspecified city. Expand JS to JavaScript and Vizag to Visakhapatnam. '
            'Convert hours to minutes. For strictly under a duration subtract one minute.'),
            tools=[match_projects],tool_use_behavior='stop_on_first_tool',
            model_settings=ModelSettings(store=False,max_tokens=500,tool_choice='required',parallel_tool_calls=False))
        await Runner.run(agent,query,max_turns=1)
    if len(plans)!=1:raise ValueError()
    return plans[0]

async def shortlist(query):
    """Plan three read-only, local searches in one model turn."""
    if not 1<=len(query.strip())<=200:raise ValueError()
    reserve()
    plans=[]
    @function_tool
    def plan_searches(city:str,skills:list[str],all_skills:bool,work_mode:Literal['','Remote','Hybrid','On-site','Field'],years:int,project_minutes:int,event_category:str,
                      event_days:int,event_mode:Literal['any','online','in person'],unsupported:bool)->str:
        """Extract shared city, role and project skills, job experience, project budget and event criteria."""
        if unsupported or len(city)>80 or len(skills)>5 or any(not s.strip() or len(s)>40 for s in skills):
            raise ValueError()
        if not -1<=years<=80 or not 0<=project_minutes<=10080 or not 0<=event_days<=365:
            raise ValueError()
        if event_category not in ['',*categories]:raise ValueError()
        plans.append(dict(city=city.strip(),skills=[s.strip() for s in skills],years=years,minutes=project_minutes,
                          category=event_category,days=event_days,mode=event_mode))
        if all_skills:plans[-1]['allSkills']=True
        if work_mode:plans[-1]['workMode']=work_mode
        return 'Apply on device'
    async with AsyncOpenAI(api_key=credential('openai'),timeout=23,max_retries=0) as client:
        agent=Agent(name='MapCoordinator',model=OpenAIResponsesModel(model='gpt-6.3-astra',openai_client=client),
            instructions=('Call plan_searches once. Search roles, events and volunteer projects within current map filters. '
                'Extract explicit constraints only. Use empty string for omitted city and category, [] for skills, '
                '-1 for unspecified experience, 0 for entry level. Convert project availability to minutes and '
                'event horizon to days, both default 0. Event mode defaults to any. Map Vizag to Visakhapatnam, '
                'Bangalore to Bengaluru, JS to JavaScript and coding contests to Competition. '
                'Use all_skills true for explicit AND between skills, false for alternatives or unspecified. '
                'Use work_mode for job work arrangements only, empty string if omitted. Online events do not imply remote jobs. '
                'Set unsupported true for mixed AND/OR, multiple work modes or any unexpressible required constraint '
                'including multiple cities, pay, specific employers or actions. '
                'Event categories: '+', '.join(categories)),
            tools=[plan_searches],tool_use_behavior='stop_on_first_tool',
            model_settings=ModelSettings(store=False,max_tokens=600,tool_choice='required',parallel_tool_calls=False))
        await Runner.run(agent,query,max_turns=1)
    if len(plans)!=1:raise ValueError()
    return plans[0]

