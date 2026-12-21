from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [375,1366]:
  p=b.new_page(viewport=dict(width=width,height=850),reduced_motion='reduce')
  q=p.locator
  errors=[]; requests=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:requests.append(r.url) if r.url.endswith('shortlist') or '/api/ai/' in r.url else None)
  p.goto('http://127.0.0.1:8746/')
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=25000)
  q('#ask').click()
  q('#ns-input').fill('Remote Flutter jobs in Kakinada')
  q('#ns-send').click()
  choices=q('#brief-results .alternatives button')
  expect(choices).to_have_count(2)
  expect(q('#brief-results article')).to_have_count(0)
  expect(q('#criteria')).to_contain_text('Remote')
  q('#watch-save').click()
  saved=p.evaluate("sessionStorage.getItem('build4real.watches.v1')")
  assert saved
  q('#brief-geography summary').click()
  expect(q('#brief-totals')).to_have_text('0 roles')
  q('#follow-query').fill('add Kotlin')
  expect(choices.first).to_be_disabled()
  q('#follow-query').fill('')
  for label,company in [('Remote','Knight21'),('Kakinada','Tech Minds')]:
   choices.filter(has_text='Remove '+label+' · 1 role').click()
   expect(q('#brief-totals')).to_have_text('1 role')
   expect(q('#brief-results article')).to_contain_text(company)
   assert p.evaluate("sessionStorage.getItem('build4real.watches.v1')")==saved
   q('#follow-undo').click()
   expect(q('#brief-totals')).to_have_text('0 roles')
  assert q('#brief').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
  assert requests==['http://127.0.0.1:8748/local-shortlist'],requests
  p.keyboard.press('Escape')
  q('#country').select_option('AU')
  q('#brief-open').click()
  q('#brief-query').fill('Remote Flutter jobs in Kakinada')
  q('#brief-local').click()
  expect(q('#brief-status')).to_contain_text('Local filters applied')
  expect(choices).to_have_count(0)
  assert not errors,errors
  print(width,'PASS',flush=True)
  p.close()
 b.close()
