from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [375,1366]:
  p=b.new_page(viewport=dict(width=width,height=900),reduced_motion='reduce')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://127.0.0.1:8746/')
  q=p.locator
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=25000)
  q('#cards-view').click()
  q('#hiring-now').click()
  for term,n in [('Go',0),('SQL',0),('mongo db',1),('postgres',1),('Remote',3)]:
   result=p.evaluate("""async keyword=>(await import('./site-actions.js')).readDirectory({kind:'roles',city:'Nellore',keyword})""",term)
   assert result['total']==n,(term,result)
   q('#finder').fill('Nellore '+term)
   expect(q('#finder-count')).to_contain_text(f'{n} indexed role')
   if n:
    q('#browse-roles').click()
    expect(q('#agent-items article')).to_have_count(n)
    p.keyboard.press('Escape')
  p.goto('http://127.0.0.1:8746/#startups')
  p.get_by_label('Filter startups by city').select_option(label='Nellore')
  for term,n in [('mongo db',1),('Go',0),('postgres',1),('SQL',0),('Remote',3)]:
   q('#hiring-search').fill(term)
   expect(q('.job-links a')).to_have_count(n)
  assert not errors,errors
  p.close()
  print(width,'PASS',flush=True)
 b.close()
