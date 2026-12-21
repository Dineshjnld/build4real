from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':390,'height':920},reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:8746/')
 expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=25000)
 p.locator('#country').select_option('FJ')
 q=p.locator('#city-query')
 q.fill('Suva')
 q.press('Enter')
 p.locator('#world-results button').first.click()
 p.locator('#global-km').fill('350')
 p.locator('#global-range button').click()
 expect(p.locator('#map-state')).to_contain_text('map edge')
 expect(p.locator('#global-nearby')).to_contain_text('350 km')
 p.locator('.explorer').screenshot(path='research/fiji-radius.png')
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 b.close()
print('PASS mobile Suva search across date line')
