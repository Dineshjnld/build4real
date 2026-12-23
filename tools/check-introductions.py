from playwright.sync_api import sync_playwright,expect
import sys
port=sys.argv[1] if len(sys.argv)>1 else '8746'
with sync_playwright() as p:
 b=p.chromium.launch()
 for w in [1440,390,320,820]:
  page=b.new_page(viewport=dict(width=w,height=930),device_scale_factor=.8)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{port}/#referrals',timeout=90000)
  expect(page.locator('.intro-talk')).to_be_visible(timeout=20000)
  assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('maplibre-gl.js'))")
  page.screenshot(path=f'output/qa/intro{w}.png',full_page=True)
  for i,phrase in [('0','400 river'),('1','route picker'),('2','double-counted'),('9','unanswered')]:
   page.locator('.intro-example select').select_option(i)
   page.get_by_text('Preview the private draft',exact=True).click()
   expect(page.locator('.intro-answer')).to_contain_text(phrase)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.get_by_text('Give referrals',exact=True).first.click()
  expect(page.locator('.intro-talk')).to_contain_text('must agree')
  page.get_by_text('Try the approval flow',exact=True).click()
  expect(page.locator('.pair-list button')).to_have_count(10)
  page.evaluate("location.hash='discover'")
  page.wait_for_selector('.maplibregl-canvas',state='attached',timeout=30000)
  assert not errors,errors
  print(w,'PASS',flush=True)
  page.close()
