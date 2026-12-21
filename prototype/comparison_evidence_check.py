from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w in (375,1440):
  p=b.new_page(viewport=dict(width=w,height=920),reduced_motion='reduce')
  q=p.locator
  errors=[];calls=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:calls.append(r.url) if '/api/ai/' in r.url else None)
  p.goto('http://127.0.0.1:8746/')
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=25000)
  q('#finder').fill('Flutter')
  expect(q('#finder-count')).to_contain_text('2 indexed roles')
  q('#compare-picker summary').click()
  q('#pair-priority').select_option('0')
  q('#suggest-pair').click()
  expect(q('#compare-help')).to_contain_text('Kakinada (1)')
  expect(q('#compare-help')).to_contain_text('Nellore (1)')
  q('#compare-form .primary').click()
  expect(q('.pair-pin')).to_have_count(2)
  for card in q('#comparison button').all():
   expect(card).to_contain_text('1 company · 1 role')
  q('.pair-evidence > summary').click()
  expect(q('.pair-evidence')).to_contain_text('Flutter')
  for i,domain in enumerate(('knight21.in','techmindsit.com')):
   section=q('.pair-evidence section').nth(i)
   section.get_by_text('Matching roles (1)').click()
   link=section.locator('details').first.locator('a')
   expect(link).to_have_count(1)
   assert domain in link.get_attribute('href')
   expect(link).to_be_visible()
  assert q('#city-desk').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  assert not errors and not calls,(errors,calls)
  print(w,'PASS',flush=True)
  p.close()
 b.close()
