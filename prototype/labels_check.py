from world import map_labels
from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
bounds=[80,16,81,17]
rows=map_labels(dict(bounds=bounds))['labels']
assert rows[0][0]=='Vijayawada' and rows[1][0]=='Guntur'
assert all(80<=lon<=81 and 16<=lat<=17 for _,lon,lat,_ in rows)
assert len(map_labels(dict(bounds=[-180,-85,180,85]))['labels'])==200
for invalid in (None, [],[80,90,81,91], [81,16,80,17], [False,1,2,3]):
 try:map_labels(dict(bounds=invalid))
 except ValueError:continue
 raise AssertionError(invalid)
print('PASS bounded population-ranked labels')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in (1440,375):
  p=b.new_page(viewport=dict(width=width,height=920),reduced_motion='reduce')
  errors=[];external=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:external.append(r.url) if r.url.startswith('https:') else None)
  p.add_init_script("localStorage.setItem('b4r-streets','off')")
  open_map(p)
  p.locator('#suggested button').filter(has_text='Vijayawada').click()
  expect(p.locator('#map-state')).to_contain_text('Vijayawada')
  p.locator('#scout-location').click()
  p.locator('#global-range button').click()
  expect(p.locator('#map-state')).to_contain_text('50 km')
  labels=p.locator('.city-labels span')
  expect(labels.first).to_be_visible(timeout=9000)
  p.locator('.geo').screenshot(path=f'research/labels-{width}.png')
  print(width,labels.all_text_contents())
  assert labels.count()>=3
  expect(p.locator('.hub-cluster[title*="Vijayawada"]')).to_have_count(0)
  expect(p.locator('.hub-dot[title*="Vijayawada"]')).to_have_count(0)
  assert p.evaluate("""()=>{
   const seen=Array.from(document.querySelectorAll('.geo .hub-dot,.geo .pin,.geo .hub-cluster,.geo #area-scan,.geo #map-state,.geo #map-controls,.geo .street-option'),e=>e.getBoundingClientRect())
   return [...document.querySelectorAll('.city-labels span')].every(n=>{
    const r=n.getBoundingClientRect()
    if(seen.some(b=>r.right>b.left&&r.left<b.right&&r.bottom>b.top&&r.top<b.bottom))return false
    seen.push(r);return true
   })
  }""")
  p.locator('#filter-button').click()
  p.locator('#layer-places').uncheck()
  expect(labels).to_have_count(0)
  p.locator('#layer-places').check()
  expect(labels.first).to_be_visible()
  p.locator('#fit').click()
  expect(p.locator('.hub-cluster[title*="Vijayawada"],.hub-dot[title*="Vijayawada"]').first).to_be_visible()
  assert not errors and not external,(errors,external)
  p.close()
 b.close()
print('PASS local labels, screen collisions, toggle, desktop and mobile')
