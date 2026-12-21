from playwright.sync_api import sync_playwright,expect
from uuid import uuid4
home='http://127.0.0.1:8746'
url=home+'/api/workspace'
token=uuid4().hex[:7]
def act(p,op,**fields):
 r=p.request.post(url,headers={'Origin':home},data=dict(op=op,**fields))
 assert r.ok,(op,r.status)
 return r.json()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 pages=[b.new_page(viewport=dict(width=w,height=950)) for w in (1440,375,375)]
 owner,helper,other=pages
 try:
  for i,p in enumerate(pages):
   act(p,'start',adult=True,consent=True,alias='Member'+str(i)+token)
  act(helper,'profile',skills='JS, React',availability='Weekends',sharing=False)
  act(other,'profile',skills='Java',availability='Weekdays',sharing=True)
  name='Garden '+token
  act(owner,'create',name=name,brief='Help gardeners plan',skill='JavaScript',task='Build a calendar',done='Test passes',minutes=45,publish=True)
  helper.goto(home+'/#workspace')
  helper.locator('.builder-finder summary').click()
  expect(helper.locator('.builder-finder')).to_contain_text(name)
  owner.goto(home+'/#workspace')
  owner.locator('article').filter(has_text=name).get_by_text('Find builders').click()
  expect(owner.locator('.builder-finder input').first).to_have_value('JavaScript')
  expect(owner.locator('#content .cards')).not_to_contain_text(token)
  act(helper,'profile',skills='JS, React',availability='Weekends',sharing=True)
  owner.reload()
  owner.locator('.builder-finder select').select_option(label=name)
  expect(owner.locator('#content .cards')).to_contain_text('Member1'+token)
  expect(owner.locator('#content .cards')).not_to_contain_text('Member2'+token)
  owner.locator('.builder-finder input').first.fill('Java, JS, React')
  owner.locator('.builder-finder input').last.fill('weekend')
  expect(owner.locator('#content .cards')).to_contain_text('Matched skills · javascript, react')
  expect(owner.locator('#content .cards')).not_to_contain_text('Member2'+token)
  other.goto(home+'/#builders')
  expect(other.locator('.builder-finder')).to_be_visible()
  assert other.evaluate('document.documentElement.scrollWidth<=innerWidth')
  act(helper,'profile',skills='JS, React',availability='Weekends',sharing=False)
  other.reload()
  expect(other.locator('.builder-finder')).to_be_visible()
  expect(other.locator('#content .cards')).not_to_contain_text('Member1'+token)
 finally:
  for p in pages:act(p,'delete',confirm=True)
  b.close()
print('PASS opt-in, private task matching, project handoff, aliases, skill boundaries and withdrawal')

