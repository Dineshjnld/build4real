from playwright.sync_api import sync_playwright,expect
from review_startup import review
from uuid import uuid4
home='http://127.0.0.1:8746'
url=home+'/api/workspace'
name='Test '+uuid4().hex[:10]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=375,height=920),reduced_motion='reduce')
 r=p.request
 try:
  assert r.post(url,headers={'Origin':home},data=dict(op='start',adult=True,consent=True,alias='Synthetic')).ok
  p.goto(home+'/#startups')
  p.locator('#new').click()
  expect(p.locator('#form-title')).to_have_text('List a startup')
  f=p.locator('#fields')
  for key,value in dict(name=name,careers='https://example.org/jobs/'+name[5:],website='https://example.org/about',summary='Building accessible maps '+name,sector='Cartography').items():
   f.locator('[name='+key+']').fill(value)
  f.locator('[name=city]').select_option('London')
  f.locator('[name=work_mode]').select_option('Hybrid')
  f.locator('[name=confirm]').check()
  f.get_by_role('button',name='Submit for review').click()
  expect(p.locator('#content')).to_contain_text('Building accessible maps',timeout=15000)
  uid=r.get(url).json()['startup']['id']
  assert review('approve',uid)==[uid]
  p.goto(home+'/?profile-test#startups')
  p.locator('#country').select_option('GB')
  p.locator('#hiring-search').fill('accessible maps '+name)
  p.locator('#content .company-actions button').click()
  for term in ('Hybrid','Cartography','example.org','Building accessible maps','Community submission'):
   expect(p.locator('#company-info')).to_contain_text(term)
  assert p.locator('#company-profile').evaluate('d=>d.scrollWidth<=d.clientWidth')
  print('PASS mobile founder submission, review, summary search and public profile')
 finally:
  r.post(url,headers={'Origin':home},data=dict(op='delete',confirm=True))
  b.close()

