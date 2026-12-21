"""Synthetic publisher checks and a read-only comparison with the active index."""
import copy
import json
from datetime import datetime, timezone, timedelta
import requests
from referral_catalog import collect, read
from screening_check import BASE, post, denied, read as get


def validate_snapshot():
    now=datetime.now(timezone.utc)
    feed=read('jobs.json',{})
    pages=read('employers.json',[])
    sample=next(r for r in feed['jobs'] if r['skills'] and not r.get('cached'))
    feed={**feed,'checked':now.isoformat(),'jobs':[{**sample,'checked':now.isoformat(),'deadline':None}]}
    def count(**changes):
        return len(collect({**feed,'jobs':[{**feed['jobs'][0],**changes}]},[],now))
    assert count()==1
    assert count(skills=[])==count(cached=True)==0
    assert count(url='https://example.org/jobs/123')==0
    assert count(company='Wrong employer')==count(role='Role · Fake city')==0
    assert count(checked=(now-timedelta(days=1)).isoformat())==0
    assert count(checked=(now+timedelta(minutes=5)).isoformat())==0
    assert count(deadline=now.isoformat())==count(deadline='broken')==0
    assert count(years=[4,2])==0
    assert not collect({**feed,'jobs':feed['jobs']*2},[],now)
    assert not collect({**feed,'boards':[]},[],now)
    page=copy.deepcopy(next(p for p in pages if p['jobs']))
    page['checked']=now.isoformat()
    page['jobs']=[{**page['jobs'][0],'checked':page['checked']}]
    page.pop('cached',None)
    page['jobs'][0].pop('cached',None)
    assert len(collect({},[page],now))==1
    assert not collect({},[page],now+timedelta(days=7))
    page['jobs'][0]['skills']=['Invented skill']
    assert not collect({},[page],now)
    print('PASS issuer and URL binding, source age, future dates, deadlines, duplicates, missing skills and cached records')


def validate_api():
    records=requests.get(BASE+'referrals/catalog',timeout=5).json()
    expected=collect(read('jobs.json',{}),read('employers.json',[]),datetime.now(timezone.utc))
    assert {r['key'] for r in records}=={row[0] for row in expected}
    assert records,'Refresh local feeds before testing the indexed offer workflow.'
    r=next(x for x in records if x['maximum'] is not None and x['maximum']<80)
    job,skill=r['job'],r['skills'][0]
    city=job.split(' · ')[-1]
    seeker,provider=requests.Session(),requests.Session()
    try:
        for s,name in ((seeker,'SampleCandidate'),(provider,'SampleProvider')):
            post(s,'start',adult=True,consent=True,alias=name)
        listing=dict(listing_key=r['key'],job=job,skill=skill,years=r['minimum'] or 0)
        for change in [dict(listing_key='missing'),dict(job='Other job'),dict(skill='Other skill'),
                       dict(years=r['maximum']+1),dict(listing_key='')]:
            denied(provider,'offer_referral',**{**listing,**change})
        oid=post(provider,'offer_referral',**listing)
        source=next(o for o in get(provider,'referrals')['offers'] if o['id']==oid)
        assert source['source']==r['source'] and source['available']
        prefs=dict(interest=city,skill=skill,project='An isolated local test')
        rev=post(seeker,'agent_memory',**prefs,years=r['maximum']+1)
        denied(seeker,'request_referral',id=oid,revision=rev)
        assert not any(x['job']==job for x in get(seeker,'referrals/city',city=city,skill=skill)['results'])
        rev=post(seeker,'agent_memory',**prefs,years=r['maximum'],revision=rev)
        hit=next(x for x in get(seeker,'referrals/city',city=city,skill=skill)['results'] if x['job']==job)
        assert hit['source']==r['source']
        thread=post(seeker,'request_referral',id=oid,revision=rev)
        post(provider,'stop_offer',id=oid)
        denied(seeker,'approve_referral',id=thread)
        print('PASS',len(records),'indexed roles, invalid listing rejections, range enforcement, source provenance and withdrawal')
    finally:
        for s in (seeker,provider):
            if s.cookies:
                post(s,'delete')


if __name__=='__main__':
    validate_snapshot()
    validate_api()
