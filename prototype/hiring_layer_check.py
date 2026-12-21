from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in (375,1440):
  p=b.new_page(viewport=dict(width=width,height=950),reduced_motion='reduce')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://127.0.0.1:8746/')
  expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=25000)
  p.locator('#filter-button').click()
  for key in ('company','project','event'):p.locator('#layer-'+key).uncheck()
  p.locator('#layer-roles').check()
  p.locator('#skill').select_option('Flutter')
  p.locator('#filter-button').click()
  expect(p.locator('#suggested')).to_contain_text('Kakinada')
  expect(p.locator('#suggested')).not_to_contain_text('Vijayawada')
  pin=p.locator('.hub-dot.hiring[aria-label*="Kakinada"]')
  expect(pin).to_contain_text('1 matching role',timeout=10000)
  pin.click()
  expect(p.locator('#roles')).to_contain_text('App Developer')
  p.locator('#filter-button').click()
  p.locator('#skill').select_option('Python')
  expect(p.locator('#roles')).to_be_empty()
  expect(p.locator('#suggested')).not_to_contain_text('Kakinada')
  expect(p.locator('#suggested')).to_contain_text('Vijayawada')
  assert not errors,errors
  p.close()
 b.close()
print('PASS role layer, matching skills, map pins and live filter changes')
