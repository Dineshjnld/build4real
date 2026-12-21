from playwright.sync_api import sync_playwright,expect
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=375,height=950),reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:8746/')
 expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=25000)
 p.locator('#brief-open').click()
 group=p.locator('#brief-results section').first
 def apply(q,live=False):
  p.locator('#brief-query').fill(q)
  button=p.locator('#brief-astra' if live else '#brief-local')
  expect(button).to_be_enabled(timeout=90000)
  button.click()
  expect(p.locator('#brief-status')).to_contain_text('filters applied',timeout=32000)
 apply('On-site Flutter and Kotlin roles, online hackathons')
 expect(group).to_contain_text('Knight21')
 expect(group).to_contain_text('Flutter and Kotlin')
 expect(group.locator('article')).to_have_count(1)
 apply('Remote Flutter jobs')
 expect(group.locator('article')).to_have_count(0)
 apply('Remote jobs in Hyderabad')
 expect(group).to_contain_text('Remote role listed for Hyderabad')
 expect(group).not_to_contain_text('Hybrid')
 p.locator('#brief-geography > summary').click()
 expect(p.locator('#brief-city option[value=Hyderabad]')).to_have_count(1)
 expect(p.locator('#brief-atlas .match-pin').first).to_have_attribute('aria-label','Hyderabad · 1 match')
 p.locator('#brief-geography > summary').click()
 apply('Hybrid jobs in Hyderabad')
 expect(group).to_contain_text('DoorDash')
 expect(group).not_to_contain_text('Remote role listed')
 apply('Python and React jobs in Vijayawada')
 expect(group.locator('article')).to_have_count(1)
 apply('Python or React jobs in Vijayawada')
 expect(group.locator('article')).to_have_count(2)
 if '--live' in sys.argv:
  apply('On-site roles requiring both Flutter and Kotlin, plus online hackathons',True)
  expect(group).to_contain_text('Knight21')
  expect(group).to_contain_text('On-site')
  expect(p.locator('#brief-status')).to_contain_text('Every requested skill')
 assert not errors,errors
 b.close()
print('PASS shortlist arrangements and AND/OR matching',sys.argv[1:])

