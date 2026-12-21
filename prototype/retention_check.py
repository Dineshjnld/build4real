"""Time-shift only unique synthetic profiles and wait for the real worker."""
import os,subprocess,requests,time,uuid
from devdb import base,port
home='http://127.0.0.1:8746'
url=home+'/api/workspace'
def sql(statement):
    env=dict(os.environ,PGPASSWORD=(base/'local-password').read_text().strip())
    return subprocess.check_output(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
        '-U','b4r_local','-d','postgres','-c',statement],env=env,text=True).strip()
def send(user,op,**fields):
    return user.post(url,json=dict(op=op,**fields),headers={'Origin':home},timeout=10)
def act(user,op,**fields):
    res=send(user,op,**fields)
    res.raise_for_status()
    return res.json()
def board(user):
    res=user.get(url,timeout=10)
    res.raise_for_status()
    return res.json()
owner,helper,legacy=[requests.Session() for _ in range(3)]
names=['ttl'+uuid.uuid4().hex for _ in range(3)]
ids=[]
try:
    for user,name in zip((owner,helper,legacy),names):
        act(user,'start',adult=True,consent=True,alias=name)
        profile=board(user)['profile']
        assert profile['automatic'] and profile['expires']
        ids.append(str(uuid.UUID(sql(f"SELECT id FROM people WHERE alias='{name}'"))))
    pid=act(owner,'create',publish=True,name=names[0],brief='Synthetic check',task='Test expiry',skill='Rust',minutes=60,done='Expiry verified')['id']
    act(helper,'apply',id=pid,revision=1,note='Synthetic application',confirm=True)
    def project():
        return next(p for p in board(owner)['projects'] if p['id']==pid)
    rid=project()['requests'][0]['id']
    act(owner,'accept',id=pid,revision=1,request=rid)
    act(helper,'update',id=pid,revision=2,note='Synthetic private update')
    assert project()['updates']
    old=act(legacy,'create',publish=True,name=names[2],brief='Legacy synthetic',task='Test visibility',skill='Rust',minutes=60,done='Hidden')['id']
    assert any(p['id']==old for p in board(owner)['projects'])
    sql(f"UPDATE people SET joined=now()-interval '8 days',notice='demo-v1' WHERE id='{ids[2]}'; UPDATE people SET joined=now()-interval '8 days' WHERE id='{ids[1]}'")
    assert board(helper)['profile'] is None
    assert not project()['updates'] and not project()['requests']
    assert all(p['id']!=old for p in board(owner)['projects'])
    assert send(owner,'apply',id=old,revision=1,note='Expired',confirm=True).status_code==409
    print('PASS expired sessions, project visibility, writes and private thread isolation',flush=True)
    deadline=time.monotonic()+80
    while sql(f"SELECT count(*) FROM people WHERE id='{ids[1]}'")!='0':
        assert time.monotonic()<deadline,'Worker did not remove expired profile'
        time.sleep(3)
    assert project()['stage']=='open' and project()['revision']==3
    assert sql(f"SELECT count(*) FROM people WHERE id IN ('{ids[0]}','{ids[2]}')")=='2'
    print('PASS automatic deletion, project reopening, active and legacy profile protection')
finally:
    for uid,name in zip(ids,names):
        sql(f"DELETE FROM people WHERE id='{uid}' AND alias='{name}'")
