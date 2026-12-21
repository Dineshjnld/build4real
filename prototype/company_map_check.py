from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import re,sys
out=Path(__file__).resolve().parents[1]/'research'/'atlas-flows'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for w in [1366,390]:
  p=b.new_page(reduced_motion='reduce',viewport=dict(width=w,height=850))
  p.set_default_timeout(35000)
  errors=[];external=set()
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:external.add(r.url.split('/')[2]) if r.url.startswith('https:') else None)
  q=p.locator
  def capture(s):
   p.wait_for_timeout(800)
   p.screenshot(path=out/f'{s}-{w}.png')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   print(w,s,q('#scope-note').text_content(),q('#pin-breakdown').inner_text(),q('#atlas .district-marker').count(),q('#atlas .district-marker img').count(),q('#street-info').text_content()[:60],errors,flush=True)
  p.goto('http://127.0.0.1:8746/#discover',wait_until='domcontentloaded',timeout=75000)
  p.wait_for_function("parseInt(document.querySelector('#finder-count').textContent)>5000")
  expect(q('#street-info')).to_contain_text('streets on',timeout=55000)
  q('#suggested [data-city=Hyderabad]').click()
  expect(q('#scope-name')).to_have_text('Hyderabad')
  q('#atlas').scroll_into_view_if_needed()
  p.wait_for_timeout(2300)
  capture('hyderabad')
  total=int(q('#scope-note').text_content().split()[0])
  area,other=[int(x.split()[0]) for x in q('#pin-breakdown button').all_inner_texts()]
  assert area+other==total and area>750
  pins=q('#atlas .district-marker')
  visible=pins.evaluate_all('els=>els.reduce((n,el)=>n+Number(el.dataset.companyCount),0)')
  print('aggregated in map bounds',visible,'of',area,flush=True)
  assert area*.85<visible<=area
  expect(q('#atlas .district-marker img').first).to_be_visible()
  cluster=q('#atlas .company-cluster').evaluate_all('''els=>els.filter(el=>{
   const r=el.getBoundingClientRect()
   return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
  }).map(el=>Number(el.dataset.companyCount)).sort((a,b)=>b-a)[0]''')
  assert cluster and cluster>1
  q(f'#atlas .company-cluster[data-company-count="{cluster}"]').first.click()
  expect(q('#company-group-count')).to_contain_text(str(cluster)+' of '+str(cluster))
  capture('cluster')
  q('#company-group-rows button').first.click()
  expect(q('#company-profile')).to_be_visible()
  p.keyboard.press('Escape')
  expect(q('#company-group')).to_be_visible()
  if q('#closer-zoom').is_visible():
   q('#closer-zoom').click()
   p.wait_for_timeout(1400)
   capture('closer')
  else:p.keyboard.press('Escape')
  q('#pin-breakdown button').last.click()
  expect(q('#company-group-count')).to_contain_text(str(other)+' of '+str(other))
  p.keyboard.press('Escape')
  q('#pin-breakdown button').first.click()
  expect(q('#company-group-rows button:not(.directory-next)')).to_have_count(24)
  q('#company-group-query').fill('Darwinbox')
  expect(q('#company-group-count')).to_contain_text('1 of '+str(area))
  q('#company-group-rows button').first.click()
  expect(q('#company-name')).to_have_text('Darwinbox')
  q('#company-info .district-info button').first.click()
  expect(q('#company-group')).to_be_hidden()
  p.wait_for_timeout(1600)
  capture('darwinbox')
  expect(q('#atlas .selected-company')).to_have_attribute('data-name','Darwinbox')
  assert not errors and not any('google' in host or 'gstatic' in host for host in external),(errors,external)
  p.close()
 b.close()
