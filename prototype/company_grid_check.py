from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,base64

out=Path(__file__).resolve().parents[1]/'research'/'atlas-flows'
assets=Path(__file__).resolve().parent/'assets'
for city in ('hyderabad','bengaluru','chennai','pune'):
 icons=json.loads((assets/('icons-'+city+'.json')).read_text())['icons']
 assert all(base64.b64decode(v,validate=True).startswith(b'\x89PNG\r\n\x1a\n') for v in icons.values())
 print(city,len(icons),'icons',flush=True)

with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=1350,height=844),reduced_motion='reduce')
 p.set_default_timeout(40000)
 q=p.locator
 errors=[];hosts=set()
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:hosts.add(r.url.split('/')[2]) if r.url.startswith('https:') else None)
 p.goto('http://127.0.0.1:8746/#discover',wait_until='domcontentloaded',timeout=60000)
 p.wait_for_function("parseInt(document.querySelector('#finder-count').textContent)>5000")
 expect(q('#street-info')).to_contain_text('streets on',timeout=55000)
 q('#suggested [data-city=Bengaluru]').click()
 expect(q('#scope-name')).to_have_text('Bengaluru')
 expect(q('#atlas .district-marker img').first).to_be_visible()
 p.wait_for_timeout(1500)
 p.screenshot(path=out/'bengaluru-1350.png')
 print('Bengaluru',q('#pin-breakdown').inner_text(),flush=True)
 q('#scope-clear').click()
 q('#cards-view').click()
 q('#finder').fill('Darwinbox')
 card=q('#company-grid article').filter(has_text='Hyderabad').filter(has_text='Darwinbox').first
 expect(card.locator('img')).to_be_visible()
 card.get_by_role('button',name='Show on map').click()
 expect(q('#atlas .selected-company')).to_have_attribute('data-name','Darwinbox')
 expect(q('#atlas .selected-company img')).to_be_visible()
 q('#atlas .selected-company').click()
 expect(q('#company-profile')).to_be_visible()
 expect(q('#company-name')).to_have_text('Darwinbox')
 p.keyboard.press('Escape')
 q('#scope-clear').click()
 assert not errors and not any('google' in h or 'gstatic' in h for h in hosts),(errors,hosts)
 print('PASS city change, filtered grid, selected map logo and profile, no external icon requests')
 b.close()
