from playwright.sync_api import sync_playwright,expect
import sys
port=sys.argv[1] if len(sys.argv)>1 else '8746'
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page(viewport=dict(width=1440,height=930),device_scale_factor=.8)
 t.set_default_timeout(60000)
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 base=f'http://127.0.0.1:{port}/'
 t.goto(base+'#studio')
 t.get_by_role('button',name='Run flow',exact=True).click()
 t.wait_for_selector('.wf-evidence')
 print(t.locator('.wf-evidence').all_text_contents()[:4],flush=True)
 assert t.locator('.wf-results>div').count()==t.locator('.wf-evidence').count()
 t.locator('.wf-evidence').first.scroll_into_view_if_needed()
 t.screenshot(path='output/qa/evidence.png')
 t.get_by_role('button',name='Decline',exact=True).click()
 t.evaluate('scrollTo(0,800)')
 t.evaluate("location.hash='startups'")
 t.wait_for_selector('#hiring-search')
 assert t.evaluate('window.scrollY')==0,t.evaluate('window.scrollY')
 print('Startups top',flush=True)
 t.screenshot(path='output/qa/startups-fixed.png')
 t.close()
 t=b.new_page()
 t.set_default_timeout(60000)
 t.on('pageerror',lambda e:errors.append(str(e)))
 blocked=[]
 t.route('**/api/startups',lambda route:blocked.append(route))
 t.goto(base+'#discover',wait_until='domcontentloaded')
 expect(t.locator('#agents')).to_have_attribute('aria-busy','true',timeout=30000)
 t.wait_for_timeout(600)
 assert 'No matches' not in t.locator('#agents').inner_text()
 assert 'No mapped matches' not in t.locator('#scope-note').inner_text()
 for _ in range(100):
  if blocked:break
  t.wait_for_timeout(100)
 assert blocked
 blocked[0].continue_()
 expect(t.locator('#agents')).not_to_have_attribute('aria-busy','true',timeout=30000)
 assert not errors,errors
 print('PASS Discover loading and ready',flush=True)
