import os
from concurrent.futures import ThreadPoolExecutor
from math import ceil
from time import perf_counter
from uuid import uuid4
import requests
base='http://127.0.0.1:'+str(int(os.environ.get('B4R_PORT','8746')))
peer='http://127.0.0.1:'+str(int(os.environ.get('B4R_PEER_PORT',os.environ.get('B4R_PORT','8746'))))
url=base+'/api/workspace'
def post(s,op,deny=False,**kw):
 r=s.post(url,json=dict(op=op,confirm=True,**kw),headers={'Origin':base},timeout=10)
 if deny:
  assert r.status_code in (400,401,409),(op,r.status_code,r.text[:80])
  return
 assert r.ok,(op,r.status_code,r.text[:80])
 return r.json().get('id')
def get(s):return s.get(url,timeout=8).json()['referrals']
a,b,c=[requests.Session() for _ in range(3)]
job='SandSpace Technologies · Software Trainee · Vijayawada'
def prefs(s,**kw):
 return post(s,'agent_memory',interest='Trainee',skill='Python',years=1,project='Built a fictional weather viewer',**kw)
try:
 for s,name in [(a,'Seeker-fox'),(b,'Provider-owl'),(c,'Other-jay')]:
  post(s,'start',alias=name,adult=True,consent=True)
 def plan(session,op='load_plan',**payload):
  return session.post(url,json=dict(op=op,**payload),headers={'Origin':base},timeout=8)
 initial=plan(a).json()
 assert initial['entries']==[]
 entries=[dict(kind='job',title='Fixture',url='https://example.test/job',note='private')]
 save=dict(confirm=True,revision=initial['revision'],entries=entries)
 assert plan(a,'save_plan',**save).ok
 assert plan(a,'save_plan',**save).status_code==409
 assert plan(b,'save_plan',**save).status_code==409
 assert plan(a).json()['entries']==entries and plan(b).json()['entries']==[]
 assert plan(requests.Session()).status_code==401
 assert plan(a,'save_plan',confirm=True,revision=plan(a).json()['revision'],entries=[dict(entries[0],url='javascript:x')]).status_code==400
 print('PASS private plans, isolation, stale revision and URL validation')
 rev=prefs(a)
 offer=post(b,'offer_referral',job=job,skill='Python',years=0)
 br=prefs(b)
 post(b,'request_referral',True,id=offer,revision=br)
 post(a,'request_referral',True,id=offer,revision='stale')
 post(c,'request_referral',True,id=offer,revision=rev)
 with b.get(peer+'/api/referrals/stream',stream=True,timeout=8) as stream:
  assert stream.ok and 'text/event-stream' in stream.headers['Content-Type']
  lines=stream.iter_lines(chunk_size=1)
  assert next(line for line in lines if line.startswith(b'data:'))==b'data: sync'
  t=post(a,'request_referral',id=offer,revision=rev)
  assert next(line for line in lines if line.startswith(b'data:'))==b'data: sync'
  snapshot=b.get(peer+'/api/referrals',timeout=8)
  assert snapshot.ok and t in str(snapshot.json())
  print('PASS authenticated SSE wakeup and recipient refresh'+(' across two instances' if peer!=base else ''))
 assert 'Seeker-fox' not in str(get(b)) and 'weather' in str(get(b))
 assert 'weather' not in str(get(c))
 post(c,'approve_referral',True,id=t)
 post(b,'approve_referral',id=t)
 post(b,'approve_referral',True,id=t)
 post(a,'referral_note',True,id=t,body='blocked')
 assert 'Provider-owl' not in str(get(a))
 post(a,'approve_referral',id=t)
 post(a,'referral_note',id=t,body='Synthetic message')
 # The first stream is closed. Reconnecting to another instance must
 # reconcile durable messages even though the original wake-up was missed.
 with b.get(base+'/api/referrals/stream',stream=True,timeout=8) as reconnect:
  assert reconnect.ok and 'text/event-stream' in reconnect.headers['Content-Type']
  lines=reconnect.iter_lines(chunk_size=1)
  assert next(line for line in lines if line.startswith(b'data:'))==b'data: sync'
  snapshot=b.get(base+'/api/referrals',timeout=8)
  assert snapshot.ok
  restored=next(row for row in snapshot.json()['threads'] if row['id']==t)
  assert [n['body'] for n in restored['notes']]==['Synthetic message']
 assert 'Provider-owl' in str(get(a))
 print('PASS reconnect recovered the missed referral message exactly once')
 key=str(uuid4())
 for _ in range(2):
  assert post(a,'referral_note',id=t,body='Retry sample',requestId=key)==t
 post(a,'referral_note',True,id=t,body='Changed message',requestId=key)
 post(a,'referral_note',True,id=t,body='Invalid request',requestId='invalid')
 thread=next(row for row in get(b)['threads'] if row['id']==t)
 assert [n['body'] for n in thread['notes']]==['Synthetic message','Retry sample']
 assert key not in str(thread)
 if peer!=base:
  def read_under_load(index):
   member=(a,b,c)[index%3]
   origin=(base,peer)[index%2]
   started=perf_counter()
   response=requests.get(origin+'/api/referrals',cookies=member.cookies.copy(),timeout=8)
   elapsed=perf_counter()-started
   assert response.ok, (index,response.status_code)
   state=response.json()
   if member is c:
    assert not any(row['id']==t for row in state['threads'])
   else:
    match=next(row for row in state['threads'] if row['id']==t)
    assert [note['body'] for note in match['notes']]==['Synthetic message','Retry sample']
   return elapsed
  started=perf_counter()
  with ThreadPoolExecutor(max_workers=12) as workers:
   timings=sorted(workers.map(read_under_load,range(120)))
  total=perf_counter()-started
  p95=timings[ceil(.95*len(timings))-1]
  print(f'PASS {len(timings)} isolated reads across two instances with 12 workers, '
        f'{len(timings)/total:.0f} reads/s and p95 {p95*1000:.0f}ms')
 post(c,'referral_note',True,id=t,body='blocked')
 assert t not in str(get(c))
 post(a,'forget_memory',revision=rev)
 assert t not in str(get(b)) and not get(a)['memory']
 post(b,'referral_note',True,id=t,body='blocked')
 print('PASS dual roles, self-referral, stale profile, scoped evidence, separate approvals, third-party isolation, chat and revocation')
finally:
 for s in (a,b,c):
  if s.cookies:post(s,'delete')
