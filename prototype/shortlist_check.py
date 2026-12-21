from playwright.sync_api import sync_playwright,expect
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [1440,375]:
  p=b.new_page(viewport=dict(width=width,height=960),reduced_motion='reduce')
  errors=[];calls=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:calls.append(r.post_data) if r.url.endswith('/shortlist') else None)
  p.goto('http://127.0.0.1:8746/')
  expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=20000)
  p.locator('#suggested button').filter(has_text='Vijayawada').click()
  expect(p.locator('#city-reply')).to_contain_text('Vijayawada')
  p.locator('#brief-open').click()
  groups=p.locator('#brief-results section')
  expect(groups).to_have_count(3)
  expect(groups.first).to_contain_text('SandSpace')
  expect(groups.first).not_to_contain_text('Hyderabad')
  assert not calls
  p.locator('#brief-query').fill('Entry-level Python jobs, projects up to 90 minutes and online hackathons in the next 30 days')
  p.locator('#brief-local').click()
  expect(p.locator('#brief-status')).to_contain_text('Local filters applied')
  expect(groups.first.locator('article')).to_have_count(1)
  expect(groups.first).to_contain_text('Software Trainee')
  p.route('**/local-shortlist',lambda route:route.fulfill(status=429,json={'error':'Busy'}),times=1)
  p.locator('#brief-local').click()
  expect(p.locator('#brief-status')).to_contain_text('Search is busy')
  expect(p.locator('#brief-local')).to_be_enabled()
  expect(groups.first.locator('article')).to_have_count(1)
  expect(groups.nth(1)).to_contain_text('30 days')
  expect(groups.last).to_contain_text('90 min')
  p.locator('#brief-query').fill('Python jobs in UnknownCity')
  p.locator('#brief-local').click()
  expect(p.locator('#brief-status')).to_contain_text('unclear')
  expect(groups.first.locator('article')).to_have_count(1)
  assert not calls
  if '--live' in sys.argv and width==1440:
   q='Entry-level Python roles, projects up to 90 minutes and online hackathons in the next 30 days'
   p.locator('#brief-query').fill(q)
   p.locator('#brief-astra').click()
   expect(p.locator('#brief-status')).to_contain_text('filters applied',timeout=32000)
   assert calls==[q]
   expect(groups.first).to_contain_text('Software Trainee')
   expect(groups.first.locator('article')).to_have_count(1)
   expect(groups.nth(1)).to_contain_text('Hackathon')
   expect(groups.nth(1)).to_contain_text('30 days')
   expect(groups.last).to_contain_text('90 min')
  assert p.locator('#brief').evaluate('d=>d.scrollWidth<=d.clientWidth')
  p.screenshot(path=f'research/shortlist-{width}.png')
  p.locator('#brief-form [type=reset]').click()
  expect(groups.first.locator('article')).to_have_count(2)
  p.keyboard.press('Escape')
  expect(p.locator('#brief-results')).to_be_empty()
  assert not errors,errors
  p.close()
 b.close()
print('PASS three-agent shortlist, scoped roles, request isolation, reset, mobile and desktop')
