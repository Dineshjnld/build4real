"""Uses isolated temporary personas against the local server. Always attempts cleanup."""
import requests,concurrent.futures as cf,uuid
home='http://127.0.0.1:8746'
url=home+'/api/workspace'
def send(user,op,**kwargs):
 return user.post(url,headers={'Origin':home},json={'op':op,**kwargs},timeout=20)
def expect(user,op,**kwargs):
 r=send(user,op,**kwargs)
 assert r.ok,(op,r.status_code,r.text[:120])
 return r.json()
def read(user):
 r=user.get(url,timeout=20)
 assert r.ok
 return r.json()
owner,a,b,visitor=[requests.Session() for _ in range(4)]
try:
 assert send(visitor,'start',alias='x',adult=False,consent=True).status_code==400
 assert visitor.post(url,json={'op':'start','adult':True,'consent':True,'alias':'x'},headers={'Origin':'http://invalid.example'}).status_code==403
 for user in [owner,a,b]:
  expect(user,'start',alias='Test-'+uuid.uuid4().hex[:8],adult=True,consent=True)
 pid=expect(owner,'create',publish=True,name='Synthetic race test',brief='Check scheduling',task='Find duplicates',skill='Rust',minutes=60,done='Return duplicates')['id']
 def project(user):
  return next(x for x in read(user)['projects'] if x['id']==pid)
 def cmd(user,op,revision=1,**kw):return expect(user,op,id=pid,revision=revision,**kw)
 cmd(a,'apply',note='A private',confirm=True)
 cmd(b,'apply',note='B private',confirm=True)
 def feed():
  r=owner.get(home+'/api/openings',timeout=10)
  r.raise_for_status()
  return [row for row in r.json() if row['id']==pid]
 assert set(feed()[0])=={'id','revision','name','task','skill','minutes','brief','done','owner','hub','point'}
 assert feed()[0]['point'] is None
 assert feed()[0]['hub'] is None
 assert send(a,'hub',id=pid,revision=1,hub='Tokyo',confirm=True).status_code==409
 assert send(owner,'hub',id=pid,revision=1,hub='Tokyo').status_code==400
 assert send(owner,'hub',id=pid,revision=1,hub='Unknown',confirm=True).status_code==400
 assert project(visitor)['requests']==[] and len(project(a)['requests'])==1
 ids=[x['id'] for x in project(owner)['requests']]
 assert send(a,'accept',id=pid,revision=1,request=ids[0]).status_code==409
 def race(i):
  with requests.Session() as s:
   s.cookies.update(owner.cookies)
   return send(s,'accept',id=pid,revision=1,request=ids[i%2]).status_code
 with cf.ThreadPoolExecutor(16) as w: results=list(w.map(race,range(100)))
 assert results.count(200)==1 and results.count(409)==99,results
 assert not feed()
 winner,loser=(a,b) if project(a)['requests'][0]['state']=='accepted' else (b,a)
 assert len([e for e in read(winner)['notices'] if e['project']==pid])==1
 cmd(winner,'update',2,note='Private progress')
 assert not project(loser)['updates'] and len(project(owner)['updates'])==1 and not project(visitor)['updates']
 cmd(winner,'submit',2,evidence='Synthetic work sample')
 cmd(owner,'ship',3)
 assert project(visitor)['credit']==None
 cmd(winner,'credit',4,share=True)
 assert project(visitor)['credit']==read(winner)['profile']['alias']
 cmd(winner,'credit',4,share=False)
 assert project(visitor)['credit']==None
 pid=expect(owner,'create',publish=True,name='Replacement test',brief='Check privacy',task='Check history',skill='Rust',minutes=60,done='History private')['id']
 cmd(a,'apply',note='First member',confirm=True)
 cmd(owner,'accept',request=project(owner)['requests'][0]['id'])
 cmd(owner,'update',2,note='Private to first team')
 expect(a,'delete',confirm=True)
 a.cookies.clear()
 assert project(owner)['stage']=='open'
 cmd(b,'apply',3,note='Second member',confirm=True)
 cmd(owner,'accept',3,request=project(owner)['requests'][0]['id'])
 assert not project(b)['updates'], 'Previous team history visible to replacement'
 pid=expect(owner,'create',publish=True,name='Hub test',brief='Map permissions',task='Test city',skill='Rust',minutes=60,done='Pass')['id']
 cmd(owner,'hub',hub='Tokyo',confirm=True)
 assert feed()[0]['hub']=='Tokyo'
 cmd(owner,'hub',2,hub=None)
 assert send(owner,'hub',id=pid,revision=1,hub='Tokyo',confirm=True).status_code==409
 assert feed()[0]['hub'] is None and project(visitor)['hub'] is None
 assert send(owner,'hub',id=pid,revision=3,hub='in:999999999',confirm=True).status_code==400
 cmd(owner,'hub',3,hub='in:1261529',confirm=True,point=[0,0])
 assert feed()[0]['hub'].startswith('Nellore, Andhra Pradesh') and feed()[0]['point']==[79.98697,14.44992]
 cmd(owner,'hub',4,hub=None)
 assert feed()[0]['point'] is None
 print('PASS: profile gate, cross-origin denial, private requests, 100-way race, one receipt, private updates, review, revocable credit and replacement privacy')
finally:
 for user in [owner,a,b]:
  if user.cookies:expect(user,'delete',confirm=True)
 if 'pid' in globals():assert not any(p['id']==pid for p in read(visitor)['projects'])
