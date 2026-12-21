from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import sys
from layout_matrix_check import CHECK
from design_check import AXE,SCAN,HASH
import hashlib
out=Path(__file__).resolve().parents[1]/'research'/'event-cards'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 p=pw.chromium.launch(channel='chrome').new_page(reduced_motion='reduce',viewport=dict(width=1440,height=900))
 p.add_init_script("localStorage.setItem('b4r-streets','off')")
 p.goto('http://127.0.0.1:8746/#discover',wait_until='domcontentloaded',timeout=75000)
 q=p.locator
 p.wait_for_selector('#upcoming article',timeout=30000)
 p.wait_for_function("parseInt(document.querySelector('#finder-count').textContent)>5000")
 p.evaluate('document.fonts.ready')
 assert hashlib.sha256(AXE.read_bytes()).hexdigest()==HASH
 p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0;')
 errors=[]
 for w in [1440,1366,1024,768,390,360,320]:
  p.set_viewport_size(dict(width=w,height=850))
  p.wait_for_timeout(220)
  q('#upcoming').evaluate("el=>el.scrollIntoView({block:'center'})")
  p.wait_for_timeout(150)
  cards=q('#upcoming article')
  print(w,cards.evaluate_all('els=>els.map(el=>Math.round(el.getBoundingClientRect().height))'),flush=True)
  q('#upcoming').locator('..').screenshot(path=out/f'{sys.argv[1]}-{w}.png')
  if sys.argv[1]=='before':continue
  for name in ['collapsed','expanded']:
   if name=='expanded':cards.first.locator('summary').click()
   bad=p.evaluate(CHECK)['bad']
   if bad:errors.append((w,name,bad))
   if w in (390,1440):
    issues=p.evaluate(SCAN)['issues']
    if issues:errors.append((w,name,[v['examples'][0][0] for v in issues]))
   if name=='expanded':
    expect(cards.first.locator('details')).to_have_attribute('open','')
    expect(cards.first.locator('.event-timing')).to_be_visible()
    if w in (390,1440):q('#upcoming').locator('..').screenshot(path=out/f'expanded-{w}.png')
    cards.first.locator('summary').click()
    expect(cards.first.locator('.event-timing')).to_be_hidden()
 assert not errors,errors
