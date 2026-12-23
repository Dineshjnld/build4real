from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
from world import lookup_world
from time import perf_counter
for term in ('me','ma','sa','mel','Melbourne','విజయవాడ'):
 start=perf_counter()
 places=lookup_world({'term':term})['places']
 print(term,round((perf_counter()-start)*1000,1),'ms',len(places),flush=True)
 assert places and len(set(p['id'] for p in places))==len(places)
assert lookup_world({'term':'విజయవాడ'})['places'][0]['name']=='Vijayawada'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [1440,375]:
  p=b.new_page(viewport={'width':width,'height':940},reduced_motion='reduce')
  calls=[];errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:calls.append(r.url) if r.url.startswith('https:') or r.url.endswith(('/openai','/gemini','/scout')) else None)
  p.add_init_script("localStorage.setItem('b4r-streets','off')")
  open_map(p)
  p.locator('#country').select_option('')
  p.locator('#scout-location').click()
  q=p.locator('#city-query')
  q.fill('Melbourne')
  expect(p.locator('#world-results')).to_contain_text('Australia',timeout=10000)
  expect(p.locator('#world-results')).to_contain_text('United States')
  q.press('ArrowDown')
  expect(q).to_have_attribute('aria-activedescendant','place-option-2158177')
  p.locator('#city-desk').screenshot(path=f'research/autocomplete-{width}.png')
  q.press('Escape')
  expect(q).to_have_attribute('aria-expanded','false')
  q.fill('విజయవాడ')
  expect(p.locator('#world-results [role=option]').first).to_contain_text('Vijayawada')
  q.press('ArrowDown')
  q.press('Enter')
  expect(p.locator('#city-reply')).to_contain_text('Vijayawada')
  expect(p.locator('#companies')).to_contain_text('SandSpace')
  q.fill('Melbourne')
  p.locator('#country').select_option('AU')
  p.locator('#scout-location').click()
  expect(q).to_have_value('')
  q.fill('Melbourne')
  expect(p.locator('#world-results')).to_contain_text('Australia')
  expect(p.locator('#world-results')).not_to_contain_text('United States')
  assert not errors and not calls,(errors,calls)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.close()
 b.close()
print('PASS alias matching, keyboard selection, country scoping, no external requests and mobile width')
