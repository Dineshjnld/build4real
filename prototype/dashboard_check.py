from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:8746'
def post(p,op,**kw):
 r=p.request.post(base+'/api/workspace',headers={'Origin':base},data=dict(op=op,confirm=True,**kw))
 assert r.ok,r.status
def click(p,name):
 p.get_by_role('button',name=name,exact=True).click()
def submit(p,**kw):
 for name,value in kw.items():
  i=p.locator('#fields [name='+name+']')
  if name in ('skill','job'):i.select_option(value)
  else:i.fill(value)
 p.locator('#fields [name=confirm]').check()
 p.locator('#fields button[type=submit]').click()
 expect(p.locator('#editor')).to_be_hidden()
def check(p):
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 a,c=[b.new_page(viewport=dict(width=w,height=900),reduced_motion='reduce') for w in (1440,390)]
 created=[]
 errors=[]
 try:
  for p,name in [(a,'DemoFox'),(c,'DemoOwl')]:
   p.set_default_timeout(6000)
   p.on('pageerror',lambda e:errors.append(str(e)))
   post(p,'start',alias=name,adult=True,consent=True)
   created.append(p)
   p.goto(base+'/#workspace')
   expect(p.get_by_text('Explore sample roles')).to_be_visible()
   check(p)
  c.locator('.reftabs button').filter(has_text='My offers').click()
  click(c,'Offer a referral')
  submit(c,job='SandSpace Technologies · Software Trainee · Vijayawada',skill='Python',years='0')
  expect(c.get_by_text('Stop offering')).to_be_visible()
  click(a,'Set up my agent')
  submit(a,interest='Trainee',skill='Python',years='1',project='Built a weather viewer with Python')
  expect(a.get_by_text('Review match')).to_be_visible()
  # A direct map link should override the opening tab for this visit.
  post(a,'workspace_view',view='offers',revision=0)
  click(a,'Map Vijayawada')
  expect(a.locator('#city-query')).to_have_value('Vijayawada')
  a.locator('#scout-location').click()
  click(a,'Check referrals in Vijayawada')
  expect(a.locator('#referral-body')).to_contain_text('Software Trainee')
  expect(a.locator('#referral-body')).not_to_contain_text('weather viewer')
  click(a,'View all matches')
  expect(a.locator('#view-picker')).to_have_text('My offers')
  expect(a.locator('.reftabs [aria-pressed=true]')).to_contain_text('Referral offers')
  click(a,'Review match')
  submit(a)
  expect(a.get_by_text('Approve introduction')).to_be_visible()
  a.screenshot(path='research/dashboard-1440.png')
  c.reload()
  expect(c.get_by_text('Approve introduction')).to_be_visible()
  expect(c.locator('.refpanel')).not_to_contain_text('DemoFox')
  check(c)
  c.screenshot(path='research/dashboard-mobile.png')
  click(c,'Approve introduction')
  submit(c)
  expect(c.get_by_text('Waiting for the other member',exact=False)).to_be_visible()
  expect(c.get_by_text('Write message')).to_have_count(0)
  click(a,'Approve introduction')
  submit(a)
  click(a,'Write message')
  submit(a,body='Thanks for reviewing my project')
  c.reload()
  c.locator('.reftabs button').filter(has_text='Inbox').click()
  expect(c.locator('.refpanel')).to_contain_text('DemoFox — Thanks for reviewing my project')
  assert not errors,errors
  print('PASS desktop/mobile referrals')
 finally:
  for p in created:post(p,'delete')
  b.close()
