from datetime import datetime,timezone,timedelta
now=datetime.now(timezone.utc)
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in (375,1366):
  p=b.new_page(viewport=dict(width=width,height=930),reduced_motion='reduce')
  q=p.locator
  errors=[]
  def block(r):
   errors.append('Unexpected cloud call')
   r.abort()
  p.route('**/api/ai/**',block)
  if width==375:p.route('**:8748/status',lambda r:r.fulfill(json={'agents':'starting','configured':{}}))
  p.on('pageerror',lambda e:errors.append(str(e)))
  rows=[dict(city='Online',category=k,name=name,organizer='Fixture',url='https://example.org/'+k,deadline=(now+timedelta(hours=12)).isoformat()) for k,name in [('Competition','Code contest'),('Hackathon','AI weekend'),('Meetup','Networking')]]
  p.route('**/api/opportunities',lambda r:r.fulfill(json=rows))
  p.route('**/assets/events.json',lambda r:r.fulfill(json={'checked':now.isoformat(),'events':[],'unavailable':[]}))
  p.goto('http://127.0.0.1:8746/')
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=30000)
  q('#ask').click()
  q('#ns-input').fill('Find online hackathons and competitions in the next 2 days')
  expect(q('#ns-send')).to_have_text('Search locally')
  q('#ns-send').click()
  if width==375:
   expect(q('#brief-status')).to_contain_text('Draft kept here')
   expect(q('#brief-query')).to_have_value('Find online hackathons and competitions in the next 2 days')
   p.unroute('**:8748/status')
   expect(q('#brief-local')).to_be_enabled(timeout=12000)
   q('#brief-local').click()
  expect(q('#brief-status')).to_contain_text('Showing events only')
  expect(q('#brief-results section')).to_have_count(1)
  expect(q('#brief-results')).to_contain_text('Code contest')
  expect(q('#brief-results')).to_contain_text('AI weekend')
  expect(q('#brief-results')).not_to_contain_text('Networking')
  q('#brief-geography summary').click()
  expect(q('#brief-totals')).to_have_text('2 events')
  q('#watch-save').click()
  expect(q('#watch-list')).to_contain_text('Hackathon or Competition')
  saved=p.evaluate("JSON.parse(sessionStorage.getItem('build4real.watches.v1'))[0]")
  assert len(saved['seen'])==2 and all(key.startswith('1|') for key in saved['seen'])
  for query,label,n in [('AI hackathons','events only',1),('Rust projects under 2 hours','projects only',1),('Flutter jobs and projects','roles and projects',2)]:
   q('#brief-query').fill(query)
   q('#brief-local').click()
   expect(q('#brief-status')).to_contain_text('Showing '+label)
   expect(q('#brief-results section')).to_have_count(n)
   if query=='AI hackathons':expect(q('#brief-totals')).to_have_text('1 event')
  assert not errors,errors
  p.close()
  print('PASS',width,flush=True)
 b.close()
