from playwright.sync_api import sync_playwright,expect
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w,h,section in [(375,760,'startups'),(1366,768,'discover'),(320,568,'projects')]:
  p=b.new_page(viewport=dict(width=w,height=h))
  errors=[];hits=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('response',lambda r:hits.append(r.status) if '/api/ai/' in r.url else None)
  p.goto('http://127.0.0.1:8746/#'+section)
  p.locator('#ask').click(timeout=12000)
  expect(p.locator('#ns-input')).to_be_focused(timeout=18000)
  for selector in ('#ns-input','#ns-send','#bot form button'):
   expect(p.locator(selector).first).to_be_in_viewport(ratio=1)
  assert p.locator('#bot').evaluate('d=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight+1')
  p.locator('#bot').screenshot(path=f'research/ask-after-{w}.png')
  p.keyboard.press('Escape')
  p.locator('#ask').click()
  expect(p.locator('#ns-input')).to_be_focused()
  if '--live' in sys.argv and w==1366:
   p.locator('#ns-input').fill('I know Python. Find a sample task in at most 100 minutes. Give its exact title and duration.')
   p.locator('#ns-send').click()
   expect(p.locator('#ns-msgs')).to_contain_text('seed exchange',timeout=60000,ignore_case=True)
   assert hits and all(x==200 for x in hits),hits
   print('Live response received',hits,flush=True)
  requests=[]
  p.on('request',lambda r:requests.append(r.url) if r.url.endswith('shortlist') or '/api/ai/' in r.url else None)
  if w==375:
   p.locator('#ns-input').fill('x'*201)
   p.locator('#ask-map').click()
   expect(p.locator('#bot')).to_be_visible()
   expect(p.locator('#ns-input')).to_have_value('x'*201)
  draft='Flutter and Kotlin jobs in Kakinada'
  p.locator('#ns-input').fill(draft)
  p.locator('#ask-map').click()
  expect(p.locator('#brief-query')).to_be_focused()
  expect(p.locator('#brief-query')).to_have_value(draft)
  expect(p.locator('#watch-save')).to_be_disabled()
  assert not requests,requests
  p.locator('#brief-local').click()
  expect(p.locator('#brief-status')).to_contain_text('Local filters applied')
  expect(p.locator('#brief-results')).to_contain_text('Knight21')
  assert requests==['http://127.0.0.1:8748/local-shortlist'],requests
  p.keyboard.press('Escape')
  p.locator('#ask').click()
  expect(p.locator('#ns-input')).to_have_value(draft)
  expect(p.locator('#ns-send')).to_have_text('Search locally')
  requests.clear()
  if w==375:p.locator('#ns-input').press('Enter')
  else:p.locator('#ns-send').click()
  expect(p.locator('#brief-status')).to_contain_text('Local filters applied')
  expect(p.locator('#brief-results')).to_contain_text('Knight21')
  assert requests==['http://127.0.0.1:8748/local-shortlist'],requests
  p.keyboard.press('Escape')
  p.locator('#ask').click()
  p.locator('#ns-input').fill('Find remote backend developer jobs at Tech Minds IT Solutions in Nellore with MongoDB and Express')
  p.locator('#ns-send').click()
  expect(p.locator('#brief-status')).to_contain_text('Showing roles only')
  expect(p.locator('#brief-results section')).to_have_count(1)
  expect(p.locator('#brief-results article')).to_have_count(1)
  expect(p.locator('#brief-results article')).to_contain_text('Backend Developer')
  expect(p.locator('#brief-results article a')).to_have_attribute('href','https://www.techmindsit.com/careers/')
  p.locator('#watch-save').click()
  p.keyboard.press('Escape')
  expect(p.locator('#watch-list')).to_contain_text('Roles only')
  assert requests==['http://127.0.0.1:8748/local-shortlist']*2,requests
  assert not errors,errors
  print('PASS',w,flush=True)
  p.close()
 b.close()
