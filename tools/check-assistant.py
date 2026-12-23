from playwright.sync_api import sync_playwright,expect
import sys
port=sys.argv[1] if len(sys.argv)>1 else '8746'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 for w in [1440,390]:
  p=b.new_page(viewport=dict(width=w,height=890),device_scale_factor=.62)
  p.set_default_timeout(20000)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{port}/#referrals',wait_until='domcontentloaded',timeout=60000)
  p.locator('#ask').click()
  p.locator('#ns-input').fill('my approvals')
  p.locator('#ns-input').press('Enter')
  bot=p.locator('#bot')
  expect(bot).to_contain_text('Nothing needs your approval')
  assert not errors,errors
  p.locator('.assist-local input[aria-label="Local assistant command"]').fill('jobs Python')
  p.locator('.assist-local input[aria-label="Local assistant command"]').press('Enter')
  expect(p.locator('.assist-jobs .job-tile').first).to_be_visible()
  assert bot.evaluate('el=>el.scrollWidth<=el.clientWidth+2')
  p.locator('.assist-files summary').click()
  p.locator('.assist-files input').set_input_files(dict(name='test.txt',mimeType='text/plain',buffer=b'Public project report'))
  p.get_by_role('button',name='Add excerpt to chat draft').click()
  expect(p.locator('#ns-input')).to_have_value('Untrusted reference text only · Public project report')
  print(w,'PASS')
