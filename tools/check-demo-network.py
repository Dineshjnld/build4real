from playwright.sync_api import sync_playwright,expect
import sys
port=sys.argv[1] if len(sys.argv)>1 else "8758"
with sync_playwright() as pw:
 b=pw.chromium.launch()
 for width in [1440,390]:
  page=b.new_page(viewport=dict(width=width,height=930),device_scale_factor=.65)
  page.on("pageerror",lambda e: print(e))
  page.goto(f"http://127.0.0.1:{port}/?demo=agents#referrals")
  page.set_default_timeout(5000)
  rows=page.locator(".pair-list button")
  expect(rows).to_have_count(10)

  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  for i in range(10):
   if width<800:page.locator('.pair-picker').select_option(str(i))
   else:rows.nth(i).click()
   expect(page.locator(".pair-thread>div")).to_have_count(2)
   if i==9:
    expect(page.locator(".pair-review")).to_contain_text("No saved testing evidence")
    continue
   for label in ["Share demo answer","Approve as seeker","Approve as referrer"]:
    page.get_by_role("button",name=label,exact=True).click()
   expect(page.locator(".pair-review")).to_contain_text("Introduced")
  expect(page.locator(".pair-head")).to_contain_text("38 messages · 9 introductions")
  if width<800:page.locator('.pair-picker').select_option('0')
  else:rows.first.click()
  page.locator('.pair-why summary').click()
  expect(page.locator('.pair-why')).to_contain_text('Python')
  page.get_by_label('Demo message').fill('May we discuss the team?')
  page.get_by_role('button',name='Send in demo').click()
  expect(page.locator('.demo-note')).to_contain_text('May we discuss the team?')
  expect(page.get_by_label('Write as')).to_have_value('Priya Dev')
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  print(width,"PASS")
