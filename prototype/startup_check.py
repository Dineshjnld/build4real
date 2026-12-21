import requests
from uuid import uuid4
from review_startup import review

home='http://127.0.0.1:8746'
url=home+'/api/workspace'
owner,other=requests.Session(),requests.Session()
def send(user,op,**kw):
    return user.post(url,json=dict(op=op,**kw),headers={'Origin':home},timeout=8)

name='Synthetic '+uuid4().hex[:10]
info=dict(name=name,city='London',careers='https://example.org/careers/'+uuid4().hex,confirm=True)
def public():
    return [s for s in requests.get(home+'/api/startups',timeout=8).json() if s['name']==name]

try:
    for u in (owner,other):
        assert send(u,'start',adult=True,consent=True,alias='Synthetic').ok
    for invalid in ['http://example.org','https://localhost','https://127.0.0.1','https://user@example.org','https://example.org/?id=1']:
        assert send(owner,'submit_startup',**dict(info,careers=invalid)).status_code==400
    uid=send(owner,'submit_startup',**info).json()['id']
    assert not public() and other.get(url).json()['startup'] is None
    assert send(other,'withdraw_startup',id=uid).status_code==409
    assert send(owner,'submit_startup',**info).status_code==409
    assert send(owner,'approve_startup',id=uid).status_code!=200
    assert review('approve',uid)==[uid]
    assert len(public())==1 and set(public()[0])=={'city','careers','reviewed','name','point'} and public()[0]['point'] is None
    assert review('reject',uid)==[uid] and not public()
    assert send(owner,'withdraw_startup',id=uid).ok
    for invalid in [dict(sector='x'*61),dict(summary='x'*241),dict(work_mode='Unknown'),
                    dict(website='https://localhost'),dict(sector=42),dict(website='http://example.org')]:
        assert send(owner,'submit_startup',**info,**invalid).status_code==400
    fields=dict(website='https://example.org/about',summary='Building accessible maps',sector='Mapping',work_mode='Hybrid')
    new=send(owner,'submit_startup',**info,**fields).json()['id']
    for record in (owner.get(url).json()['startup'],next(r for r in review() if r['id']==new)):
        assert all(record[k]==v for k,v in fields.items())
    assert not review('approve',uid) and not public()
    assert review('approve',new)==[new] and public()
    assert all(public()[0][k]==v for k,v in fields.items())
    assert send(owner,'withdraw_startup',id=new).ok and not public()
finally:
    for u in (owner,other):
        if u.cookies:send(u,'delete',confirm=True).raise_for_status()
print('PASS private submissions, URL checks, operator review, revocation and withdrawal')
