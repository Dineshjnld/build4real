from world import lookup_world
from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
from math import nan
def at(lat,lon,country=''):
    return lookup_world(dict(country=country,lat=lat,lon=lon))['places']
assert at(-37.814,144.96332)[0]['id']==2158177
assert not at(0,-140)
assert not at(-37.814,144.96332,'GB')
for lat,lon in [(nan,0),(91,0),(0,181),('0',0),(True,False)]:
    try:at(lat,lon)
    except ValueError:continue
    raise AssertionError('Invalid point accepted')
for code in ('FR','CH'):
    rows=at(46.2,6.14,code)
    assert rows and all(r['country']==code and 0<=r['km']<=100 for r in rows)
    assert [r['km'] for r in rows]==sorted(r['km'] for r in rows)
print('PASS border filter, distance ranking, open ocean and invalid coordinates')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    for width in (1440,375):
        p=b.new_page(viewport=dict(width=width,height=940),reduced_motion='reduce')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        open_map(p)
        p.locator('#country').select_option('AU')
        expect(p.locator('#map-state')).to_contain_text('Australia')
        p.locator('#map-message').get_by_role('button',name='Use map').click()
        expect(p.locator('#map-message')).to_be_hidden()
        expect(p.locator('#country')).to_have_value('AU')
        expect(p.locator('#atlas canvas')).to_be_focused()
        p.locator('#nearest').focus()
        p.keyboard.press('Enter')
        expect(p.locator('#point-places button').first).to_contain_text('Canberra')
        expect(p.locator('#point-close')).to_be_focused()
        p.keyboard.press('Escape')
        expect(p.locator('#nearest')).to_be_focused()
        p.locator('#atlas canvas').click()
        # A map tap now sets a radius. The nearby places control opens the
        # same city list as the keyboard action, around the new map centre.
        expect(p.locator('#scope-distance [aria-pressed=true]')).to_have_text('50 km')
        p.locator('#nearest').click()
        expect(p.locator('#point-places')).to_contain_text('Canberra')
        p.locator('.explorer' if width==375 else '.geo').screenshot(path=f'research/point-{width}.png')
        p.locator('#point-places').get_by_text('Canberra',exact=True).click()
        expect(p.locator('#point-panel')).to_be_hidden()
        expect(p.locator('#city-reply')).to_contain_text('Canberra')
        p.locator('#scout-location').click()
        p.locator('#global-range button').click()
        expect(p.locator('#map-state')).to_contain_text('Canberra · 50 km')
        p.locator('#brief-open').click()
        expect(p.locator('#brief-scope')).to_contain_text('Canberra · Within 50 km')
        p.keyboard.press('Escape')
        p.locator('#country').select_option('IN')
        expect(p.locator('#nearest')).to_be_hidden()
        assert not errors,errors
        p.close()
    b.close()
print('PASS point and keyboard selection, radius and shortlist on desktop and mobile')



