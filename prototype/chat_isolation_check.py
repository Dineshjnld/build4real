"""Use a fresh browser context with synthetic profile and an intercepted chat gateway."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,api,button
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(reduced_motion='reduce')
 p.set_default_timeout(25000)
 q=p.locator
 calls=[];errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def reply(route):
  calls.append(route.request.post_data or '')
  route.fulfill(status=403,json={'error':'Test gateway'})
 p.route('**/api/ai/**',reply)
 p.route('https://**',lambda route:route.abort())
 p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
 entry=q('#ns-input')
 def conversation(tag):
  q('#ask').click()
  expect(entry).to_be_focused(timeout=25000)
  entry.fill(tag)
  q('#ns-send').click()
  q('#review-send').click()
  expect(q('#ns-msgs')).to_contain_text(tag)
  expect(q('#ns-newchat')).to_be_enabled(timeout=15000)
  entry.fill(tag+' unsent')
  p.keyboard.press('Escape')
  q('#guide-float').click()
  q('#guide-text').fill(tag+' guide')
  p.keyboard.press('Escape')
 def clean(tag):
  expect(entry).to_have_value('')
  expect(q('#guide-text')).to_have_value('')
  for selector in ['#ns-msgs','#ns-rows','#review-text','#guide-panel']:
   expect(q(selector)).not_to_contain_text(tag)
 created=False
 try:
  conversation('GuestOnlyDemo')
  button(p,'Create profile').first.click()
  f=q('#fields')
  f.locator('[name=alias]').fill('DemoRobin')
  for name in ['adult','consent']:f.locator('[name='+name+']').check()
  f.locator('[type=submit]').click()
  created=True
  expect(button(p,'Delete demo profile')).to_be_visible(timeout=15000)
  clean('GuestOnlyDemo')
  before=len(calls)
  conversation('OwnerOnlyDemo')
  assert len(calls)>before and not any('GuestOnlyDemo' in c for c in calls[before:])
  p.once('dialog',lambda d:d.accept())
  button(p,'Delete demo profile').click()
  expect(button(p,'Create profile').first).to_be_visible(timeout=15000)
  created=False
  clean('OwnerOnlyDemo')
  before=len(calls)
  conversation('NextGuestDemo')
  assert len(calls)>before and not any('OwnerOnlyDemo' in c for c in calls[before:])
  api(p,'start',alias='DemoPending',adult=True,consent=True)
  created=True
  p.reload(wait_until='domcontentloaded')
  expect(button(p,'Delete demo profile')).to_be_visible(timeout=20000)
  pending=[]
  p.unroute('**/api/ai/**',reply)
  p.route('**/api/ai/**',lambda route:pending.append(route))
  q('#ask').click()
  entry.fill('UnfinishedOwnerDemo')
  q('#ns-send').click()
  q('#review-send').click()
  expect(q('#ns-newchat')).to_be_disabled()
  p.keyboard.press('Escape')
  p.once('dialog',lambda d:d.accept())
  with p.expect_navigation(wait_until='domcontentloaded',timeout=25000):
   button(p,'Delete demo profile').click()
  created=False
  assert pending
  for route in pending:route.abort()
  expect(button(p,'Create profile').first).to_be_visible(timeout=20000)
  clean('UnfinishedOwnerDemo')
  expect(q('#ns-newchat')).to_be_enabled()
  print('PASS deletion while an intercepted model request is outstanding')
  assert not errors,errors
  print('PASS guest to owner to guest, Ask AI history, review, trace, guide drafts and mocked outbound messages')
 finally:
  if created and button(p,'Delete demo profile').count():api(p,'delete')
  b.close()
