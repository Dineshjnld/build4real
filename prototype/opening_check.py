from playwright.sync_api import sync_playwright,expect
from uuid import uuid4
home='http://127.0.0.1:8746'
url=home+'/api/workspace'
name='Calendar '+uuid4().hex[:8]
def act(p,op,**fields):
 r=p.request.post(url,headers={'Origin':home},data=dict(op=op,**fields))
 assert r.ok,(op,r.status)
 return r.json()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 owner=b.new_page(viewport=dict(width=1440,height=960))
 helper=b.new_page(viewport=dict(width=375,height=915))
 try:
  for p,alias in [(owner,'Owner'),(helper,'Helper')]:
   act(p,'start',adult=True,consent=True,alias=alias)
  act(helper,'profile',skills='JS, React',availability='Weekends',sharing=False)
  uid=act(owner,'create',name=name,brief='Help gardeners plan',skill='JavaScript',task='Build a calendar',done='Test passes',minutes=45,publish=True)['id']
  owner.goto(home+'/?ignored=1#workspace')
  owner.locator('article').filter(has_text=name).locator('.opening-link').click()
  owner.locator('.opening-page summary').click()
  link=owner.get_by_label('Opening link').input_value()
  assert link==home+'/#projects/'+uid,link
  helper.goto(link)
  expect(helper.locator('.opening-page')).to_contain_text('Matches your listed skill')
  assert helper.evaluate('document.documentElement.scrollWidth<=innerWidth')
  helper.get_by_text('Apply to join',exact=True).click()
  helper.locator('#fields [name=note]').fill('Private application note')
  helper.locator('#fields [name=confirm]').check()
  helper.get_by_text('Send application',exact=True).click()
  expect(helper.locator('#content')).to_contain_text('Private application note')
  for p in (owner,helper):
   p.goto(link)
   p.reload()
   expect(p.locator('.opening-page')).to_contain_text(name)
   expect(p.locator('#content')).not_to_contain_text('Private application note')
   expect(p.locator('.opening-page')).not_to_contain_text('Apply to join')
  project=next(r for r in owner.request.get(url).json()['projects'] if r['id']==uid)
  act(owner,'pause',id=uid,revision=project['revision'])
  helper.reload()
  expect(helper.locator('#content')).to_contain_text('unavailable')
  expect(helper.locator('.opening-page')).to_have_count(0)
 finally:
  for p in (owner,helper):act(p,'delete',confirm=True)
  b.close()
print('PASS clean local link, private matching, application, hidden notes, duplicate and paused state')
