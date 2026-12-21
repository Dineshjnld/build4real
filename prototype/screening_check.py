"""Two-party exchange with an isolated third account, no model/network keys."""
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4
import requests

BASE = 'http://127.0.0.1:8746/api/'
ORIGIN = {'Origin': 'http://127.0.0.1:8746'}
ROLE = 'SandSpace Technologies · Software Trainee · Vijayawada'
SEEKER, PROVIDER, OTHER = [requests.Session() for _ in range(3)]
SECRET = 'Private note ' + str(uuid4())
ANSWER = 'Checked parser boundaries ' + str(uuid4())


def post(s, op, **kw):
    r = s.post(BASE+'workspace', json={'op':op,'confirm':True,**kw}, headers=ORIGIN, timeout=8)
    assert r.status_code == 200, (op,r.status_code,r.text[:100])
    return r.json().get('id')


def read(s, path='workspace', **params):
    r = s.get(BASE+path, params=params, timeout=8)
    assert r.status_code == 200 and r.headers['cache-control']=='no-store', (path,r.status_code)
    assert not r.headers.get('access-control-allow-origin')
    return r.json()


def denied(s, op, **kw):
    r = s.post(BASE+'workspace', json={'op':op,'confirm':True,**kw}, headers=ORIGIN, timeout=8)
    assert r.status_code in (400,401,409), (op,r.status_code)


def reply(s, fields):
    return s.post(BASE+'workspace',json=fields,headers=ORIGIN,timeout=8).status_code


def run():
    for s, name in zip([SEEKER,PROVIDER,OTHER],['Seeker','Provider','Other']):
        post(s,'start',alias=name,adult=True,consent=True)
    prefs=dict(skill='Python',project='Demo weather viewer',interest='Software',years=2,
               testing=ANSWER,debugging=SECRET)
    rev = post(SEEKER,'agent_memory',**prefs)
    assert 'referrals' not in read(SEEKER,'workspace',community_only='true')
    offer = dict(job=ROLE,skill='Python',years=2)
    denied(PROVIDER,'offer_referral',**offer,topic='anything')
    denied(PROVIDER,'offer_referral',**offer,topic='__proto__')
    assert SECRET not in str(read(SEEKER))
    assert read(SEEKER,'referrals/evidence',topic='testing')==dict(revision=rev,fields={'testing':ANSWER})
    assert read(SEEKER,'referrals/evidence',topic='ownership')['fields']=={}
    for s in [OTHER,PROVIDER,requests.Session()]:
        assert s.get(BASE+'referrals/evidence',timeout=8).status_code==409
    offer_id=post(PROVIDER,'offer_referral',**offer,topic='testing')
    paused=post(SEEKER,'set_matching',revision=rev,paused=True)
    denied(SEEKER,'set_matching',revision=rev,paused=False)
    denied(SEEKER,'request_referral',id=offer_id,revision=paused)
    paused=post(SEEKER,'agent_memory',revision=paused,**prefs)
    assert read(SEEKER,'referrals/city',city='Vijayawada')['paused']
    assert not read(SEEKER,'referrals/city',city='Vijayawada')['results']
    rev=post(SEEKER,'set_matching',revision=paused,paused=False)
    city=read(SEEKER,'referrals/city',city='Vijayawada',skill='Python')
    assert city['matched']>=1 and all(set(r)=={'job','skill','minimum'} for r in city['results'])
    assert not any(x in str(city) for x in (rev,SECRET,ANSWER,'weather viewer',offer_id))
    assert read(SEEKER,'referrals/city',city='Vijayawada',skill='Rust')['matched']==0
    thread=post(SEEKER,'request_referral',id=offer_id,revision=rev)
    assert read(SEEKER,'referrals/city',city='Vijayawada',skill='Python')['matched']==city['matched']-1
    fields=dict(op='respond_screening',id=thread,decision='share',revision=rev,topic='testing',confirm=True)
    paused=post(SEEKER,'set_matching',revision=rev,paused=True)
    denied(SEEKER,**{**fields,'revision':paused})
    assert SEEKER.get(BASE+'referrals/evidence?topic=testing',timeout=8).status_code==409
    rev=post(SEEKER,'set_matching',revision=paused,paused=False)
    denied(SEEKER,**fields)
    fields['revision']=rev
    for s in [PROVIDER,OTHER,SEEKER]:
        denied(s,'approve_referral',id=thread)
        denied(s,'referral_note',id=thread,body='Not yet')
    for s in [PROVIDER,OTHER]:
        denied(s,**fields)
    for override in [dict(confirm=False),dict(revision='stale'),dict(topic='debugging'),
                     dict(decision='accept'),dict(answer='invented')]:
        denied(SEEKER,**{**fields,**override})
    assert ANSWER not in str(read(PROVIDER))
    # Only one consent write may win, even across two tabs.
    with ThreadPoolExecutor(2) as executor:
        results=list(executor.map(lambda _:reply(SEEKER,fields), range(2)))
    assert sorted(results)==[200,409],results
    denied(SEEKER,**{**fields,'decision':'decline'})
    provider=read(PROVIDER)['referrals']
    assert provider['threads'][0]['evidence']==ANSWER and SECRET not in str(provider)
    assert ANSWER not in str(read(OTHER))
    post(PROVIDER,'approve_referral',id=thread)
    denied(SEEKER,'referral_note',id=thread,body='Still locked')
    post(SEEKER,'approve_referral',id=thread)
    post(SEEKER,'referral_note',id=thread,body='Now open')
    post(PROVIDER,'stop_offer',id=offer_id)
    assert ANSWER not in str(read(PROVIDER))
    missing=post(PROVIDER,'offer_referral',**offer,topic='ownership')
    t2=post(SEEKER,'request_referral',id=missing,revision=rev)
    skip={**fields,'id':t2,'topic':'ownership'}
    denied(SEEKER,**skip)
    post(SEEKER,**{**skip,'decision':'decline'})
    result=read(PROVIDER)['referrals']['threads'][0]
    assert result['evidence'] is None and result['decision']=='decline'
    post(PROVIDER,'approve_referral',id=t2)
    post(SEEKER,'agent_memory',revision=rev,**prefs)
    assert not read(PROVIDER)['referrals']['threads']
    denied(SEEKER,**skip)
    print('PASS scoped lookups, match filters, consent, concurrent responses, isolation, abstention and withdrawal')


if __name__=='__main__':
    try:
        run()
    finally:
        for member in (SEEKER, PROVIDER, OTHER):
            if member.cookies:
                post(member,'delete')
