from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width,city,company,area in [(1440,'Hyderabad','Darwinbox','HITEC City'),(375,'Vijayawada','SandSpace Technologies','Patamata'),(1366,'Bengaluru','Zerodha','JP Nagar 4th Phase')]:
  p=b.new_page(viewport=dict(width=width,height=940),reduced_motion='reduce')
  errors=[];external=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:external.append(r.url) if r.url.startswith('https:') else None)
  open_map(p)
  p.locator('#suggested button').filter(has_text=city).click()
  assert not external
  if city=='Bengaluru':
   p.locator('.street-option summary').click()
   p.locator('#streets').check()
   expect(p.locator('#street-info')).to_contain_text('streets on',timeout=55000)
   p.locator('.district-marker').click(timeout=6000)
   expect(p.locator('#company-name')).to_have_text(company)
  else:
   p.get_by_role('button',name='Details for '+company+' in '+city).click()
  p.get_by_role('button',name='Explore '+area).click()
  expect(p.locator('.district-marker')).to_contain_text(company,timeout=24000)
  expect(p.locator('#street-info')).to_contain_text('streets on',timeout=55000)
  expect(p.locator('#landmark-scan')).to_be_enabled(timeout=35000)
  p.mouse.move(0,0)
  p.locator('.geo').screenshot(path=f'research/district-{width}.png')
  if city=='Vijayawada':
   expect(p.locator('.district-marker span')).to_have_text('3')
   p.locator('#filter-button').click()
   p.locator('#skill').select_option('Python')
   expect(p.locator('.district-marker span')).to_have_text('2')
   p.locator('#layer-company').uncheck()
   expect(p.locator('.district-marker')).to_have_count(0)
   p.locator('#layer-company').check()
   expect(p.locator('.district-marker')).to_have_count(1)
   p.locator('#filter-button').click()
  p.locator('#landmark-scan').click()
  print(width,p.locator('#landmark-note').inner_text(),p.locator('#landmarks button').count(),errors,flush=True)
  p.keyboard.press('Escape')
  p.locator('#area-scan').click()
  expect(p.locator('#companies')).to_contain_text(company)
  expect(p.locator('#companies')).to_contain_text(area)
  p.locator('#area-scan').click()
  p.locator('#tilt').click()
  expect(p.locator('#tilt')).to_have_attribute('aria-pressed','true')
  if not p.locator('#streets').is_visible():p.locator('.street-option summary').click()
  p.locator('#streets').uncheck()
  expect(p.locator('.district-marker')).to_have_count(0)
  assert all(u.startswith('https://tiles.openfreemap.org/') for u in external)
  assert not errors,errors
  p.close()
 b.close()
