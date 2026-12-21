"""Run from the workspace root. --live sends one directory question through the configured gateway."""
from playwright.sync_api import sync_playwright,expect
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=1366,height=880))
 errors=[]; turns=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r: turns.append(r.post_data_json) if '/api/ai/' in r.url else None)
 p.goto('http://127.0.0.1:8746/')
 p.locator('#ask').click()
 expect(p.locator('#ns-input')).to_be_visible(timeout=18000)
 expect(p.locator('#agent-app')).to_contain_text('2 website actions connected')
 def ask(kind,city,keyword='Any'):
  return p.evaluate("async a=>(await import('./site-actions.js')).readDirectory(a)",dict(kind=kind,city=city,keyword=keyword))
 assert ask('companies','Nellore')['results'][0]['name']=='Tech Minds IT Solutions'
 assert ask('roles','Nellore','MongoDB')['results'][0]['name']=='Backend Developer'
 assert ask('roles','Kakinada','Kotlin')['total']==1
 assert ask('roles','Unknown')['total']==0
 assert len(ask('companies','Any')['results'])==5
 assert ask('events','Online')['total']>0
 assert not turns
 if '--live' in sys.argv:
  p.locator('#ns-input').fill('Which companies are listed in Nellore? Include the exact source link.')
  p.locator('#ns-send').click()
  p.locator('#review-send').click()
  expect(p.locator('#ns-msgs')).to_contain_text('Tech Minds',timeout=65000)
  names=[m.get('function',{}).get('name') for t in turns for m in t['messages'] for m in m.get('tool_calls',[])]
  print(len(turns),names,flush=True)
  assert 'website_read_directory' in names and 'directory_scout' in names
  assert any('techmindsit.com/careers' in str(m) for t in turns for m in t['messages'] if m['role']=='tool')
  p.get_by_role('button',name='Map Nellore').click()
  expect(p.locator('#map-state')).to_contain_text('Nellore')
  expect(p.locator('#companies')).to_contain_text('Tech Minds')
 assert not errors,errors
 print('PASS browser action and directory checks')
 b.close()
