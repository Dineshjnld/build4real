from playwright.sync_api import sync_playwright
import sys
port=sys.argv[1] if len(sys.argv)>1 else '8746'
with sync_playwright() as p:
 b=p.chromium.launch()
 for w in [1440,390]:
  page=b.new_page(viewport=dict(width=w,height=1000),device_scale_factor=.6)
  page.on('pageerror',lambda e: print(e))
  page.set_default_timeout(20000)
  page.goto(f'http://127.0.0.1:{port}/?view=jobs#opportunities',wait_until='domcontentloaded',timeout=60000)

  page.wait_for_selector('.job-tile')
  page.wait_for_timeout(400)
  assert page.locator('.job-tile img').count()>0
  assert len(set(page.locator('.job-id strong').all_text_contents()))>=5
  page.get_by_role('button',name='Python',exact=True).first.click()
  page.get_by_role('button',name='SQL',exact=True).first.click()
  assert '2/2' in page.locator('.job-fit').first.inner_text()
  page.screenshot(path=f'output/qa/jobs{w}.png')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print(w,page.locator('.job-tile img').count(),page.evaluate('document.documentElement.scrollWidth-innerWidth'))
  page.locator('.job-details summary').first.click()
  assert page.locator('.job-details dl').first.is_visible()
  assert 'Experience' in page.locator('.job-details dl').first.inner_text()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.locator('.ref-jobs input').fill('Python')
  page.wait_for_selector('.job-tile')
  page.locator('.job-foot button').first.click()
  page.wait_for_selector('.ref-scope')
