"""Local-only integration test with independent temporary profiles."""
from uuid import uuid4
import requests

base = 'http://127.0.0.1:8746'
url = base + '/api/workspace'
def post(session, op, denied=False, **body):
    response = session.post(url, json=dict(op=op,confirm=True,**body),headers={'Origin':base},timeout=15)
    if denied:
        assert response.status_code in (400,409), (op,response.status_code)
        return
    assert response.ok, (op,response.status_code)
    return response.json()

def teams(session):
    return session.get(url+'?community_only=true',timeout=10).json()['eventTeams']

lead,first,second,other = sessions = [requests.Session() for _ in range(4)]
try:
    for session in sessions:
        post(session,'start',alias='Fixture-'+uuid4().hex[:8],adult=True,consent=True)
    post(lead,'team_create',True,title='Invalid',capacity=1)
    key = post(lead,'team_create',title='Local test',capacity=3)['id']
    code = teams(lead)[0]['invite']
    assert not teams(first)
    preview = post(first,'team_preview',invite=code)
    assert preview['id']==key and 'members' not in preview
    for member in (first,second):
        post(member,'team_join',id=key,invite=code,role='Tester')
        assert teams(member)[0]['invite'] is None
    post(other,'team_join',True,id=key,invite=code,role='Tester')
    post(first,'team_goal',True,id=key,milestone='Denied')
    post(lead,'team_goal',id=key,milestone='Review')
    assert teams(second)[0]['milestone']=='Review' and not teams(other)
    post(second,'team_leave',id=key)
    assert not teams(second)
    post(lead,'team_rotate',id=key)
    post(other,'team_join',True,id=key,invite=code,role='Tester')
    post(first,'team_close',True,id=key)
    post(lead,'team_close',id=key)
    assert not teams(first)
    print('PASS team preview, private roster, capacity, milestone, leave, rotation and closure')
finally:
    for session in sessions:
        if session.cookies:
            post(session,'delete')
