from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from layout_matrix_check import CHECK
from design_check import AXE,SCAN,HASH
import hashlib

out=Path(__file__).resolve().parents[1]/'research'/'event-cards'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(20000)
 p.goto('http://127.0.0.1:8746/#opportunities',wait_until='domcontentloaded',timeout=60000)
 q=p.locator
 expect(q('#events article').first).to_be_visible()
 p.evaluate('document.fonts.ready')
 assert hashlib.sha256(AXE.read_bytes()).hexdigest()==HASH
 p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0;')
 for width in [1270,1440,1130,1024,768,390,360,320]:
  p.set_viewport_size(dict(width=width,height=610 if width==1270 else 830))
  p.evaluate('scrollTo(0,0)')
  p.wait_for_timeout(320)
  p.screenshot(path=out/f'list-{width}.png')
  total=q('#events article').count()
  if q('#open-month').is_visible():q('#open-month').click()
  expect(q('.month-days')).to_be_visible()
  assert q('.month-days').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length===7")
  first=q('#event-dates [data-day]').first
  n=int(first.get_attribute('data-count'))
  first.click()
  expect(q('#events article')).to_have_count(n)
  q('#events summary').first.click()
  expect(q('#events .event-timing').first).to_be_visible()
  if width in (1270,390):
   p.screenshot(path=out/f'day-{width}.png')
   issues=p.evaluate(SCAN)['issues']
   if issues:errors.append((width,[v['examples'][0] for v in issues]))
  bad=p.evaluate(CHECK)['bad']
  if bad:errors.append((width,bad))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  q('#reset-day').click()
  expect(q('#events article')).to_have_count(total)
  nxt=q('#event-dates .month-controls button').last
  month=q('#event-dates h2').text_content()
  if nxt.is_enabled():
   nxt.click()
   expect(q('#event-dates h2')).not_to_have_text(month)
   q('#event-dates .month-controls button').first.click()
   expect(q('#event-dates h2')).to_have_text(month)
  if q('#open-month').is_visible():q('#open-month').click()
  print(width,total,'results, first row',q('#events article').first.bounding_box()['height'],flush=True)
 q('#event-search').fill('nosucheventforlayouttest')
 expect(q('#event-count')).to_contain_text('No upcoming matches')
 expect(q('#event-dates')).to_be_hidden()
 q('#event-search').fill('')
 expect(q('#events article')).to_have_count(total)
 b.close()
 assert not errors,errors
