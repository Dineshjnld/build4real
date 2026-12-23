from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in [1440,375]:
  p=b.new_page(viewport=dict(width=width,height=960),reduced_motion='reduce')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  open_map(p)
  if width==375:
   p.locator('#country').select_option('IN')
   p.locator('#scout-location').click()
   expect(p.locator('#india-panel')).to_be_visible()
  p.locator('#scout-compare').click()
  if width==375:expect(p.locator('#city-a option[value=London]')).to_have_count(0)
  p.locator('#city-a').select_option('Vijayawada')
  p.locator('#city-b').select_option('Vijayawada')
  p.get_by_role('button',name='Compare locally').click()
  expect(p.locator('#compare-help')).to_contain_text('different')
  p.locator('#city-b').select_option('Kakinada')
  p.get_by_role('button',name='Compare locally').click()
  expect(p.locator('#comparison')).to_contain_text('km apart')
  # The directory snapshot can add company locations. Check the card against
  # the underlying Kakinada companies, including the original three.
  companies=p.locator('.pair-evidence section').last.locator('details').filter(has_text='Companies').locator('a')
  names=[text.removesuffix(' ↗') for text in companies.all_text_contents()]
  assert {'Knight21 Digi Hub','Krify','Spondias','Nyros Technologies'}<=set(names),names
  total=len(names)
  expect(p.locator('#comparison button').last).to_contain_text(f'{total} companies')
  expect(p.locator('#comparison button').last).to_contain_text('1 indexed role')
  expect(p.locator('.pair-pin')).to_have_count(2)
  # On phones the comparison form sits below the map in document flow.
  p.locator('.geo').scroll_into_view_if_needed()
  for pin in p.locator('.pair-pin').all():expect(pin).to_be_in_viewport()
  p.locator('.explorer').screenshot(path=f'research/compare-{width}.png')
  p.locator('.pair-pin').last.click()
  expect(p.locator('#map-state')).to_contain_text('Kakinada')
  p.locator('#scout-matches').click()
  p.locator('#agents button').first.click()
  expect(p.locator('#agent-items')).to_contain_text('Knight21')
  expect(p.locator('#agent-items')).not_to_contain_text('SandSpace')
  p.keyboard.press('Escape')
  p.locator('#scout-compare').click()
  p.locator('#comparison button').first.click()
  expect(p.locator('#city-reply')).to_contain_text('Vijayawada')
  p.locator('#scout-location').click()
  p.locator('#all-cities').click()
  expect(p.locator('#comparison')).to_be_empty()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors,errors
  p.close()
 b.close()
print('PASS local city comparison, map pins, country filter, career handoff and reset')

