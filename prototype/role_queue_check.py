"""Check the local guest workspace with the seeded job index."""
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('http://127.0.0.1:8746/#workspace',wait_until='domcontentloaded')
 rows=p.locator('.queue-pick')
 expect(rows.first).to_be_visible(timeout=30000)
 for i,w in enumerate([1440,390,320]):
  p.set_viewport_size(dict(width=w,height=900))
  row=rows.nth(i)
  if row.get_attribute('aria-expanded')!='true':row.press('Enter')
  expect(p.locator('.preview-body h2')).to_have_text(row.locator('strong').inner_text())
  expect(p.locator('.preview-place strong')).to_have_text(row.locator('.queue-city').inner_text())
  assert p.locator('.source-link').get_attribute('href').startswith('https://')
  p.wait_for_timeout(900)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.screenshot(path='research/queue-'+str(w)+'.png')
  if w<960:
   row.click()
   expect(p.locator('.role-preview')).to_have_count(0)
   row.click()
 p.locator('.preview-links button').click()
 expect(p.locator('body')).to_have_attribute('data-screen','discover')
 assert not errors,errors
 print('PASS queue')
 b.close()
