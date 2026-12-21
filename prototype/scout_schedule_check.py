"""Check real scheduled scans without keeping an applicant browser open."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from time import monotonic,sleep
from uuid import uuid4,UUID
import os
import subprocess
import requests
from devdb import base,port
from screening_check import read,post,denied,reply


def state(member):
    return read(member,'referrals')


def rev(member):
    return state(member)['memory']['revision']


def change(member,op,tool,**kwargs):
    return post(member,op,revision=rev(member),tool=tool,**kwargs)


def check_ran(member,tool,previous=None):
    until=monotonic()+22
    while monotonic()<until:
        snapshot=state(member)
        task=snapshot['schedules'][tool]
        if task['runs'] and task['runs'][0]['at']!=previous:
            return snapshot
        sleep(.45)
    raise AssertionError(('No worker result',tool,task))


def force_due(member,tool):
    move_deadline(rev(member),tool)


def move_deadline(memory_revision,tool):
    # Move only this synthetic profile's next check back by several intervals.
    # No public endpoint permits changing the clock or injecting results.
    assert tool in ('jobs','referrals')
    revision=UUID(memory_revision)
    statement=f"""
    SET statement_timeout='5s';
    UPDATE scout_schedules s SET next_at=now()-interval '29 hours 10 minutes'
    FROM agent_preferences p WHERE s.owner_id=p.owner_id AND p.revision='{revision}'
      AND s.tool='{tool}' AND p.project='Fictional schedule test' RETURNING 1;
    """
    res=subprocess.run(['psql','-X','-Aqt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
                        '-U','b4r_local','-d','postgres'],input=statement.encode(),timeout=10,
                       check=True,stdout=subprocess.PIPE,env=dict(os.environ,
                       PGPASSWORD=(base/'local-password').read_text().strip()))
    assert res.stdout.strip()==b'1'


def fixture(member):
    catalog=read(member,'referrals/catalog')
    return next(r for r in catalog if 'Flutter' in r['skills'] and r['job'].endswith(' · Kakinada'))


def run(a,b,c):
    for member,name in zip([a,b,c],['Schedule demo','Provider demo','Isolation demo']):
        post(member,'start',adult=True,consent=True,alias=name)
    source=fixture(b)
    secret=str(uuid4())
    prefs=dict(skill='Flutter',years=1,interest='Developer',project='Fictional schedule test',testing=secret)
    original=post(a,'agent_memory',**prefs)
    post(c,'agent_memory',**prefs)
    assert state(a)['schedules']=={} and state(a)['alerts']==[]
    job=dict(tool='jobs',hours=1,city='Kakinada',revision=original)
    for override in [dict(confirm=False),dict(tool='drafts'),dict(hours=0),dict(hours=True),
                     dict(hours=2),dict(city='Made-up city'),dict(ask_ai=True),dict(owner='other')]:
        denied(a,'save_schedule',**{**job,**override})
    denied(c,'save_schedule',**job)
    assert rev(a)==original
    first=post(a,'save_schedule',**job)
    denied(a,'save_schedule',**job)
    assert first!=original
    snapshot=check_ran(a,'jobs')
    watch=snapshot['schedules']['jobs']
    assert watch['active'] and watch['hours']==1 and watch['city']=='Kakinada'
    assert watch['runs'][0]['matched']==watch['runs'][0]['added']>=1
    assert all(x['job'].endswith(' · Kakinada') for x in snapshot['alerts'])
    item=next(x for x in snapshot['alerts'] if x['item']==source['key'])
    assert item['url']==source['source'] and item['priority']
    assert secret not in str(snapshot['schedules'])+str(snapshot['alerts'])
    assert state(c)['alerts']==[] and state(c)['schedules']=={}
    assert 'referrals' not in read(a,'workspace',community_only='true')
    denied(c,'read_alerts',ids=[item['id']],revision=rev(c))
    denied(a,'read_alerts',ids=[item['id'],str(uuid4())],revision=first)
    denied(a,'read_alerts',ids=[item['id']]*2,revision=first)
    assert item in state(a)['alerts']
    post(a,'read_alerts',ids=[item['id']],revision=first)
    denied(a,'read_alerts',ids=[item['id']],revision=first)
    force_due(a,'jobs')
    repeat=check_ran(a,'jobs',watch['runs'][0]['at'])
    runs=repeat['schedules']['jobs']['runs']
    assert len(runs)==2 and runs[0]['added']==0
    assert not any(alert['item']==item['item'] for alert in repeat['alerts'])
    due=datetime.fromisoformat(repeat['schedules']['jobs']['next'])
    assert 0<(due-datetime.now(timezone.utc)).total_seconds()<=3600
    # An invalid replacement cannot remove an existing schedule.
    denied(a,'save_schedule',revision=first,tool='jobs',hours=6,city='Unknown city')
    assert state(a)['schedules']==repeat['schedules']
    change(a,'save_schedule','jobs',hours=6,city='Nellore')
    changed=check_ran(a,'jobs')
    assert len(changed['schedules']['jobs']['runs'])==1
    assert changed['alerts'] and all(x['job'].endswith(' · Nellore') for x in changed['alerts'])
    offer=post(b,'offer_referral',listing_key=source['key'],job=source['job'],skill='Flutter',years=0)
    change(a,'save_schedule','referrals',hours=24,city='')
    snapshot=check_ran(a,'referrals')
    assert any(x['item']==offer and x['tool']=='referrals' for x in snapshot['alerts'])
    assert not state(a)['threads'] and not state(b)['threads']
    assert not state(b)['alerts'] and secret not in str(state(b))
    change(a,'pause_schedule','referrals',paused=True)
    assert not any(x['tool']=='referrals' for x in state(a)['alerts'])
    change(a,'pause_schedule','referrals',paused=False)
    assert any(x['item']==offer for x in state(a)['alerts'])
    post(a,'request_referral',id=offer,revision=rev(a))
    assert not any(x['item']==offer for x in state(a)['alerts'])
    post(a,'close_referral',id=state(a)['threads'][0]['id'])
    post(a,'block_referral',scope='offer',id=offer)
    assert not any(x['item']==offer for x in state(a)['alerts'])
    change(a,'set_tool','jobs',enabled=False)
    assert not state(a)['schedules']['jobs']['active'] and not state(a)['alerts']
    denied(a,'save_schedule',tool='jobs',hours=1,city='',revision=rev(a))
    post(a,'set_matching',paused=True,revision=rev(a))
    assert not any(t['active'] for t in state(a)['schedules'].values())
    denied(a,'save_schedule',tool='referrals',hours=6,city='',revision=rev(a))
    job_version=rev(a)
    updates=[dict(op='remove_schedule',tool=t,revision=job_version,confirm=True) for t in ('jobs','referrals')]
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(lambda v:reply(a,v),updates))==[200,409]
    assert len(state(a)['schedules'])==1
    post(a,'forget_memory',revision=rev(a))
    assert not state(a)['alerts'] and not state(a)['schedules']
    print('PASS opt-in worker, owner boundaries, scope edits, stale writes, catch-up, deduplication, pauses, blocks, requests and deletion')


if __name__=='__main__':
    members=[requests.Session() for _ in range(3)]
    try:
        run(*members)
    finally:
        for member in members:
            if member.cookies:
                post(member,'delete')
