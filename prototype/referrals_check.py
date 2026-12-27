import os
from uuid import uuid4
import requests
base='http://127.0.0.1:'+str(int(os.environ.get('B4R_PORT','8746')))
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
 rev=prefs(a)
 offer=post(b,'offer_referral',job=job,skill='Python',years=0)
 br=prefs(b)
 post(b,'request_referral',True,id=offer,revision=br)
 post(a,'request_referral',True,id=offer,revision='stale')
 post(c,'request_referral',True,id=offer,revision=rev)
 t=post(a,'request_referral',id=offer,revision=rev)
 assert 'Seeker-fox' not in str(get(b)) and 'weather' in str(get(b))
 assert 'weather' not in str(get(c))
 post(c,'approve_referral',True,id=t)
 post(b,'approve_referral',id=t)
 post(b,'approve_referral',True,id=t)
 post(a,'referral_note',True,id=t,body='blocked')
 assert 'Provider-owl' not in str(get(a))
 post(a,'approve_referral',id=t)
 post(a,'referral_note',id=t,body='Synthetic message')
 assert 'Synthetic message' in str(get(b)) and 'Provider-owl' in str(get(a))
 key=str(uuid4())
 for _ in range(2):
  assert post(a,'referral_note',id=t,body='Retry sample',requestId=key)==t
 post(a,'referral_note',True,id=t,body='Changed message',requestId=key)
 post(a,'referral_note',True,id=t,body='Invalid request',requestId='invalid')
 thread=next(row for row in get(b)['threads'] if row['id']==t)
 assert [n['body'] for n in thread['notes']]==['Synthetic message','Retry sample']
 assert key not in str(thread)
 post(c,'referral_note',True,id=t,body='blocked')
 assert t not in str(get(c))
 post(a,'forget_memory',revision=rev)
 assert t not in str(get(b)) and not get(a)['memory']
 post(b,'referral_note',True,id=t,body='blocked')
 print('PASS dual roles, self-referral, stale profile, scoped evidence, separate approvals, third-party isolation, chat and revocation')
finally:
 for s in (a,b,c):
  if s.cookies:post(s,'delete')
