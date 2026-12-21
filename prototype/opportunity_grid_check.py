from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w in (375,1280):
  p=b.new_page(viewport=dict(width=w,height=900),reduced_motion='reduce')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  rows=[dict(name='Test '+kind,category=kind,city=city,url='https://example.org/'+kind,organizer='Fixture',deadline='2099-12-30T16:00:00Z') for kind,city in [('Competition','Online'),('Hackathon','Kakinada')]]
  p.route('**/api/opportunities',lambda route:route.fulfill(json=rows))
  p.goto('http://127.0.0.1:8746/')
  q=p.locator
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=30000)
  q('#browse-kind').select_option('Hackathon')
  expect(q('#suggested')).to_contain_text('Kakinada')
  q('#cards-view').click()
  expect(q('#company-grid')).to_contain_text('Test Hackathon')
  expect(q('#company-grid')).not_to_contain_text('Test Competition')
  q('#company-grid article').filter(has_text='Test Hackathon').get_by_text('Show on map').click()
  expect(q('#map-state')).to_contain_text('Kakinada')
  q('#browse-roles').click()
  expect(q('#agent-items')).to_contain_text('Test Hackathon')
  expect(q('#agent-items')).not_to_contain_text('Test Competition')
  p.keyboard.press('Escape')
  q('#browse-kind').select_option('Competition')
  q('#cards-view').click()
  expect(q('#company-grid')).to_contain_text('Test Competition')
  expect(q('#finder-count')).to_contain_text('online')
  q('#browse-kind').select_option('projects')
  expect(q('#finder-count')).to_contain_text('project')
  expect(q('#company-grid')).not_to_contain_text('Test Competition')
  q('#browse-kind').select_option('')
  expect(q('#finder')).to_be_visible()
  assert not errors,errors
  print(w,'PASS',flush=True)
  p.close()
 b.close()
