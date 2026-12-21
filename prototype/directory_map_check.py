"""Exercise the registered browser action without sending any chat messages."""
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [320,1366]:
  p=b.new_page(viewport=dict(width=width,height=568 if width==320 else 900),reduced_motion='reduce')
  q=p.locator
  errors=[];cloud=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:cloud.append(r.url) if '/api/ai/' in r.url else None)
  p.goto('http://127.0.0.1:8746/#startups')
  expect(q('#country option[value=AU]')).to_have_count(1)
  q('#country').select_option('AU')
  q('#ask').click()
  expect(q('#ns-input')).to_be_focused(timeout=18000)
  def result(kind,city):
   p.evaluate("""async ([kind,city])=>{
    const tools={}
    const site=await import('./site-actions.js')
    site.registerActions({register:t=>tools[t.name]=t})
    await tools.read_directory.execute({kind,city,keyword:'Any'})
   }""",[kind,city])
  result('events','Online')
  expect(q('#answer-cities')).to_be_hidden()
  result('companies','Nellore')
  expect(q('#answer-cities')).to_contain_text('Switch to Worldwide and map Nellore')
  expect(q('#country')).to_have_value('AU')
  expect(q('#ns-input')).to_be_in_viewport(ratio=1)
  assert q('#bot').evaluate('d=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight+1')
  q('#ns-newchat').click()
  expect(q('#answer-cities')).to_be_hidden()
  result('roles','Kakinada')
  q('#answer-cities button').click()
  expect(q('#country')).to_have_value('')
  expect(q('#map-state')).to_contain_text('Kakinada',timeout=18000)
  expect(q('#roles')).to_contain_text('App Developer')
  expect(q('#answer-cities')).to_be_hidden()
  assert not errors and not cloud,(errors,cloud)
  print(width,'PASS',flush=True)
  p.close()
 b.close()
