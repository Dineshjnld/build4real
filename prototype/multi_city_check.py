"""Use the running Rust worker and current public listings with fictional profiles."""
import requests
from uuid import uuid4
from screening_check import read, post, denied
from scout_schedule_check import state,rev,change,check_ran


def run(owner,peer,first,second):
    for user in (owner,peer,first,second):
        post(user,'start',alias='Cities'+uuid4().hex,adult=True,consent=True)
    hidden='Evidence'+uuid4().hex
    for profile in (owner,peer):
        post(profile,'agent_memory',skill='Flutter',years=1,interest='Developer',project='Map fixture',testing=hidden)
    full=read(first,'referrals/catalog')
    targets=['Kakinada','Nellore']
    offers=[]
    for city,provider in zip(targets,[first,second]):
        role=next(r for r in full if r['job'].endswith(' · '+city) and 'Flutter' in r['skills'])
        offers.append(post(provider,'offer_referral',listing_key=role['key'],job=role['job'],skill='Flutter',years=0))
    cities=['Nellore','Hyderabad','Kakinada']
    new=change(owner,'save_schedule','jobs',hours=6,cities=cities)
    result=check_ran(owner,'jobs')
    jobs=result['schedules']['jobs']
    assert jobs['cities']==sorted(cities) and jobs['active']
    last=jobs['runs'][0]
    records={row['city']:row for row in last['cities']}
    assert set(records)==set(cities)
    assert all(records[city]['indexed']==sum(row['job'].endswith(' · '+city) for row in full) for city in cities)
    for field in ['indexed','matched','added']:
        assert sum(row[field] for row in records.values())==last[field]
    assert all(records[city]['matched']>=1 for city in targets)
    assert len(result['alerts'])==last['matched']==last['added']
    assert all(hit['job'].split(' · ')[2] in cities for hit in result['alerts'])
    assert hidden not in str(jobs)+str(result['alerts'])
    assert not state(peer)['schedules'] and not state(peer)['alerts']
    denied(peer,'save_schedule',revision=new,tool='jobs',hours=6,cities=cities)
    for case in [dict(cities=None),dict(cities=[]),dict(cities=['']),dict(cities=['Kakinada','']),
                 dict(cities=['unknown','Nellore']),dict(cities=['Nellore','Nellore']),
                 dict(cities=['Kakinada','Nellore','Hyderabad','Bengaluru','Pune','London']),
                 dict(cities=['Nellore'],city=''),dict(cities=['Nellore'],city=None),dict(cities=['Nellore',' Kakinada']),
                 dict(cities=sorted(cities)),dict(cities='Kakinada'),dict(cities=[0]),dict()]:
        denied(owner,'save_schedule',tool='jobs',hours=6,revision=new,**case)
    assert rev(owner)==new and state(owner)['schedules']['jobs']==jobs
    receipt=result['alerts'][0]['id']
    post(owner,'read_alerts',revision=new,ids=[receipt])
    change(owner,'save_schedule','jobs',cities=sorted(cities),hours=1)
    again=check_ran(owner,'jobs',last['at'])
    assert len(again['schedules']['jobs']['runs'])==2
    assert again['schedules']['jobs']['runs'][0]['added']==0
    assert receipt not in [h['id'] for h in again['alerts']]
    change(owner,'save_schedule','referrals',hours=24,cities=['Nellore','Hyderabad'])
    result=check_ran(owner,'referrals')
    assert result['schedules']['jobs']['cities']==sorted(cities)
    assert {hit['item'] for hit in result['alerts'] if hit['tool']=='referrals'}=={offers[1]}
    change(owner,'save_schedule','referrals',hours=24,cities=targets)
    result=check_ran(owner,'referrals')
    assert {hit['item'] for hit in result['alerts'] if hit['tool']=='referrals'}==set(offers)
    assert not any(state(user)['threads'] for user in (owner,first,second))
    change(owner,'pause_schedule','referrals',paused=True)
    assert not any(h['tool']=='referrals' for h in state(owner)['alerts'])
    change(owner,'remove_schedule','referrals')
    change(owner,'save_schedule','jobs',hours=6,city='Nellore')
    result=check_ran(owner,'jobs')
    assert result['schedules']['jobs']['cities']==['Nellore']
    assert result['alerts'] and all(h['job'].endswith(' · Nellore') for h in result['alerts'])
    change(owner,'save_schedule','jobs',hours=6,city='')
    result=check_ran(owner,'jobs')
    assert result['schedules']['jobs']['cities']==[] and result['schedules']['jobs']['runs'][0]['indexed']==len(full)
    print('PASS multi-city jobs and referrals, city counts, invalid scopes, private reads, retained receipts, pause, narrowing and explicit worldwide coverage')


if __name__=='__main__':
    members=[requests.Session() for _ in range(4)]
    try:
        run(*members)
    finally:
        for member in members:
            if member.cookies:post(member,'delete')
