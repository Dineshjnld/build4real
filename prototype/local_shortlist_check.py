import asyncio,os,socket,tempfile
from unittest.mock import patch
from agent_runtime import dispatch,offline_shortlist
import sys
assert not any(name=='agents' or name.startswith(('google.adk','neuro_san','langgraph')) for name in sys.modules)
async def test():
    one='Entry-level Python jobs, projects up to 90 minutes and online hackathons in the next 30 days'
    two='Flutter or React Native in Vizag, projects under 2 hours, competitions in 2 weeks'
    a,b=await asyncio.gather(offline_shortlist(one),offline_shortlist(two))
    assert await dispatch('/local-shortlist',one)==a
    print(a,b)
    assert a==dict(city='',skills=['Python'],years=0,minutes=90,category='Hackathon',days=30,mode='online')
    assert b==dict(kinds=['events','projects'],city='Visakhapatnam',skills=['Flutter','React Native'],years=-1,minutes=119,category='Competition',days=14,mode='any')
    for q in ('Python jobs in London and Paris','Rust in UnknownCity','online and in person events','under 0 minutes','AWS 90 years','hackathons under 2 hours','remote hybrid Python jobs','negative -5 hours','Java and Kotlin or Swift'):
        try:await offline_shortlist(q)
        except ValueError:continue
        raise AssertionError(q)
    plan=await offline_shortlist('on-site Flutter and Kotlin roles, online hackathons')
    assert plan['kinds']==['roles','events']
    assert (await offline_shortlist('projects'))['kinds']==['projects']
    assert (await offline_shortlist('events'))['kinds']==['events']
    both=await offline_shortlist('online hackathons and competitions in 2 weeks')
    assert both['categories']==['Hackathon','Competition'] and both['kinds']==['events'] and both['days']==14
    assert plan['workMode']=='On-site' and plan['allSkills'] and plan['mode']=='online'
    plan=await offline_shortlist('Remote backend developer jobs at Tech Minds IT Solutions in Nellore with MongoDB and Express')
    assert plan['rolesOnly'] and plan['title']=='backend developer' and plan['city']=='Nellore'
    assert plan['employer']=='Tech Minds IT Solutions' and plan['skills']==['MongoDB','Express'] and plan['allSkills']
    assert (await offline_shortlist('remote Python jobs'))['workMode']=='Remote'
    basic=await dispatch('/plan','Python jobs in Nellore')
    assert basic==dict(city='Nellore',view='careers',skill='Python',category='Job')
with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ,{'LOCALAPPDATA':tmp,'OPENAI_API_KEY':'','GOOGLE_API_KEY':'','GEMINI_API_KEY':''}):
    async def isolated():
        with patch.object(socket.socket,'connect',side_effect=AssertionError('Unexpected network call')) as network:
            await test()
            network.assert_not_called()
    asyncio.run(isolated())
print('PASS concurrent local agents, aliases, skills, dates, budgets and rejection')
