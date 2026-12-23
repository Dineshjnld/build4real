"""Scout UI checks with an isolated, short-lived fictional profile and no model calls."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import api, HOME
from layout_matrix_check import CHECK
from design_check import SCAN, AXE, HASH
import hashlib

folder=Path(__file__).resolve().parents[1]/'research'/'agent-workspace'
declared=json.loads(Path(__file__).with_name('build4real.network.json').read_text(encoding='utf8'))['tools']
folder.mkdir(exist_ok=True)
secret='Built a Python service to validate weather station readings.'
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome')
 page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
 page.set_default_timeout(30000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r:errors.append('unexpected model call') if '/api/ai/' in r.url else None)
 q=page.locator
 def tab(name):
  q(f'.scout-switch button[data-view="{name}"]').click()
  expect(q('.scout-studio')).to_have_attribute('data-view',name)
 def capture(name):
  page.evaluate('scrollTo(0,0)')
  page.wait_for_timeout(200)
  page.screenshot(path=folder/f'{name}-{page.viewport_size["width"]}.png')
  result=page.evaluate(CHECK)
  if result['bad'] or result['small']:errors.append([name,result])
  print(name,result['bad'],result['small'],flush=True)
 try:
  api(page,'start',alias='ScoutDemo',adult=True,consent=True)
  api(page,'profile',skills='Python, SQL',availability='Weekends',sharing=False)
  api(page,'agent_memory',skill='Python',years=3,project=secret,interest='Engineer')
  page.goto(HOME+'/#workspace',wait_until='domcontentloaded')
  expect(q('.scout-grid')).to_be_visible(timeout=30000)
  assert hashlib.sha256(AXE.read_bytes()).hexdigest()==HASH
  page.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0;')
  for w,h in [(1440,900),(390,844)]:
   page.set_viewport_size({'width':w,'height':h})
   for name in ['graph','profile','messages','evals','runs','skills','access','setup']:
    tab(name)
    if name=='profile':
     expect(q('.candidate-space')).to_contain_text(secret)
     expect(q('.candidate-space')).to_contain_text('SQL')
    elif name=='messages':
     expect(q('.network-tree button')).to_have_count(len(declared))
     assert set(q('.network-tree button').evaluate_all('nodes => nodes.map(n=>n.dataset.agent)'))=={t['name'] for t in declared}
     q('[data-agent="directory_scout"]').click()
     expect(q('.network-route p')).to_contain_text('Directory search')
     for specialist,tool,scope in [('referral_guide','website_read_referral_example','candidate notes or messages'),
                                    ('project_lead','website_read_project_brief','first task and review criteria')]:
      branch=q('.network-branch').filter(has=q(f'[data-agent="{specialist}"]'))
      branch.locator(f'[data-agent="{tool}"]').click()
      expect(q('.network-route p')).to_contain_text(scope)
    elif name=='evals':
     expect(q('.evaluation')).to_have_count(4)
     expect(q('[data-result=fail]')).to_have_count(0)
    if name in ['graph','messages','evals','runs','setup']:
     expect(q('.scout-studio')).not_to_contain_text(secret)
    capture(name)
    if w==1440 and name in ('graph','profile','messages','setup','evals','runs'):
     issues=page.evaluate(SCAN)['issues']
     if issues:errors.append((name,[(i['rule'],i['examples'][0][0]) for i in issues]))
   q('.model-route').last.locator('button').click()
   expect(q('#bot')).to_be_visible()
   if q('#bot .ns-settings').count():expect(q('#bot .ns-settings')).to_have_attribute('open','')
   page.keyboard.press('Escape')
   tab('graph')
   q('.scout-run').click()
   expect(q('.flow-caption')).to_contain_text('Scout refreshed',timeout=30000)
   tab('runs')
   assert q('.trace-history option').count()>1
   tab('evals')
   q('.eval-history').select_option('1')
   expect(q('[data-result=fail]')).to_have_count(0)
  assert not errors,errors
  print('PASS private evidence, network, run history, evaluations and settings')
 finally:
  if page.context.cookies():api(page,'delete')
  browser.close()
