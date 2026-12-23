import json,requests
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright,expect
from world import lookup_world
from review_startup import review

catalog=json.loads(Path(__file__).with_name('assets').joinpath('countries.json').read_text('utf8'))
empty=set()
for code,entry in catalog.items():
    rows=lookup_world({'country':code})['places']
    if not rows:empty.add(code)
    assert bool(rows)==bool(entry['count'])
    assert all(r['country']==code and -90<=r['lat']<=90 and -180<=r['lon']<=180 for r in rows)
assert empty=={'AQ','BV','HM','UM'} and len(catalog)==250
print('PASS all 250 country/territory catalog entries')
home='http://127.0.0.1:8746'
api=home+'/api/workspace'
user=requests.Session()
def send(op,**fields):
    r=user.post(api,headers={'Origin':home},json=dict(op=op,**fields),timeout=10)
    r.raise_for_status()
    return r.json()
name='Melbourne Demo '+uuid4().hex[:8]
try:
    send('start',adult=True,consent=True,alias='Test Studio')
    uid=send('submit_startup',city='world:2158177',name=name,careers='https://example.org/'+uuid4().hex,confirm=True)['id']
    assert review('approve',uid)==[uid]
    item=next(r for r in requests.get(home+'/api/startups',timeout=8).json() if r['name']==name)
    assert item['point']==[144.96332,-37.814] and item['city']=='Melbourne, Victoria, AU · 2158177'
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome')
        p=b.new_page(viewport={'width':375,'height':830})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(home+'/#discover')
        country=p.locator('#country')
        expect(country.locator('option')).to_have_count(251)
        country.select_option('AU')
        p.locator('#scout-location').click()
        q=p.locator('#city-query')
        q.fill('Melbourne')
        q.press('Enter')
        p.locator('#place-option-2158177').click()
        expect(p.locator('#companies')).to_contain_text(name)
        q.fill('Geelong')
        q.press('Enter')
        p.locator('#world-results button[title*=Geelong]').first.click()
        expect(p.locator('#city-reply')).to_contain_text('Geelong')
        p.locator('#global-km').fill('10')
        p.locator('#global-range button').click()
        expect(p.locator('#global-nearby')).to_contain_text('within 10 km')
        expect(p.locator('#global-nearby')).not_to_contain_text(name)
        p.locator('#global-km').fill('100')
        p.locator('#global-range button').click()
        expect(p.locator('#global-nearby')).to_contain_text(name)
        expect(p.locator('#map-state')).to_contain_text('Geelong · 100 km',timeout=20000)
        p.locator('#brief-open').click()
        expect(p.locator('#brief-scope')).to_contain_text('Geelong · Within 100 km')
        expect(p.locator('#brief-results')).not_to_contain_text('Online')
        p.keyboard.press('Escape')
        p.locator('#global-nearby button').filter(has_text='Clear radius').click()
        expect(p.locator('#global-nearby')).to_be_empty()
        expect(p.locator('#map-state')).to_contain_text('City centre · Geelong')
        expect(country).to_have_value('AU')
        p.locator('#more-trigger').click()
        p.get_by_role('link',name='Startups',exact=True).click()
        expect(p.locator('#content')).to_contain_text(name)
        country.select_option('JP')
        expect(p.locator('#content')).not_to_contain_text(name)
        country.select_option('AQ')
        expect(p.locator('#country-info')).to_contain_text('No indexed')
        p.get_by_role('link',name='Opportunities',exact=True).click()
        p.locator('#filter-button').click()
        p.locator('#include-online').uncheck()
        expect(p.locator('#event-count')).to_contain_text('No upcoming matches')
        p.locator('#more-trigger').click()
        p.get_by_role('link',name='Map',exact=True).click()
        country.select_option('IN')
        expect(p.locator('#region option')).to_have_count(37)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        b.close()
finally:
    if user.cookies:send('delete',confirm=True)
print('PASS public Melbourne coordinates, country filters, city lookup, empty states and India navigation')
