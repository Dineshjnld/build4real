"""Local map integration with real GeoNames centre points and in-memory test rows."""
from contextlib import closing
import json
import sqlite3
from playwright.sync_api import sync_playwright,expect
from world import target
from layout_matrix_check import HOME,OUT
from screening_ui_check import button


def check(browser):
    with closing(sqlite3.connect(target.with_name('world.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        points={name:[lon,lat] for name,lon,lat in db.execute("""
          SELECT name,lon,lat FROM cities
          WHERE (country='FJ' AND name='Suva') OR (country='WS' AND name='Apia')
        """)}
    assert len(points)==2
    p=browser.new_page(reduced_motion='reduce',viewport=dict(width=1366,height=768))
    p.set_default_timeout(20000)
    labels,errors,api_writes=[],[],[]
    def note(request):
        if request.method!='POST':return
        if request.url.endswith('/map-labels'):
            labels.append((json.loads(request.post_data),request.headers.get('cookie')))
        elif '/api/' in request.url:api_writes.append(request.url)
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.on('request',note)
    p.goto(HOME+'#workspace',wait_until='domcontentloaded')
    expect(button(p,'Map jobs and referrals')).to_be_visible()
    # Supply the real renderer two precise centre coordinates without publishing
    # a record, replacing the live feed or invoking any employer service.
    p.evaluate("""async points=>{
      const {openDeskMap}=await import('./assets/desk-map.js')
      const roles=Object.keys(points).map(city=>({city,title:'Geography fixture',company:'Fixture',label:'Test data only'}))
      openDeskMap({sets:{roles,picks:[],referrals:[]},mode:'roles',points,
        names:{WS:{name:'Samoa'},FJ:{name:'Fiji'}},country:'',
        nation:city=>city==='Apia'?'WS':'FJ',
        goToCity:city=>{const b=document.createElement('button');b.textContent=city;return b},
        watch:{cities:['Suva','Apia']}})
      document.querySelector('#desk-map .desk-map-head small').textContent='Geography test · Synthetic listings'
    }""",points)
    dialog=p.locator('#desk-map')
    atlas=p.locator('#desk-atlas')
    expect(atlas).to_have_attribute('data-ready','true',timeout=35000)
    expect(atlas.locator('.match-pin:not(.grouped)')).to_have_count(2)
    expect(atlas.locator('.city-labels span').first).to_be_visible()
    def check_fit():
        assert atlas.evaluate("""el=>{
         const box=el.getBoundingClientRect(),pins=[...el.querySelectorAll('.match-pin')].map(b=>b.getBoundingClientRect())
         return pins.length===2&&pins.every(r=>r.left>=box.left&&r.top>=box.top&&r.right<=box.right&&r.bottom<=box.bottom)&&
                Math.abs(pins[1].x-pins[0].x)>box.width*.22
        }""")
    check_fit()
    windows=[]
    for body,cookie in labels:
        assert not cookie and set(body)=={'bounds'}
        w,s,e,n=body['bounds']
        assert -180<=w<e<=180 and -86<=s<n<=86
        if -28<s<-13 and -19<n<-1:windows.append((w,e))
    assert any(w>130 and e==180 for w,e in windows) and any(w==-180 and e<-135 for w,e in windows),windows
    p.screenshot(path=OUT/'workspace-date-line.png')
    p.set_viewport_size(dict(width=390,height=844))
    p.wait_for_function("document.querySelector('#desk-atlas canvas').clientWidth<390")
    p.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    check_fit()
    atlas.locator('.match-pin').filter(has_text='Apia').click()
    expect(p.locator('#desk-map-city')).to_have_value('Apia')
    expect(p.locator('#desk-map-country')).to_have_value('WS')
    button(dialog,'Back to comparison').click()
    expect(dialog.locator('.compare-place-name')).to_have_text(['Suva','Apia'])
    p.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    assert not errors and not api_writes,(errors,api_writes)
    print('PASS Suva and Apia, distinct visible pins at two widths, date-line label windows, country navigation, no API writes')
    p.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        check(browser)
        browser.close()
