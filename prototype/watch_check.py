import requests,uuid
from map_ui import open_map, expect_map_overview
from playwright.sync_api import sync_playwright,expect
url='http://127.0.0.1:8746'
owner=requests.Session()
name='Watch '+uuid.uuid4().hex[:10]
def act(op,**fields):
    r=owner.post(url+'/api/workspace',json=dict(op=op,**fields),headers={'Origin':url},timeout=8)
    r.raise_for_status()
    return r.json()
try:
    act('start',alias='Synthetic',adult=True,consent=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome')
        p=b.new_page(viewport=dict(width=375,height=880),reduced_motion='reduce')
        errors=[];calls=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:calls.append(r.url) if r.url.endswith('/shortlist') else None)
        open_map(p)
        p.locator('#suggested button').filter(has_text='Vijayawada').click()
        expect(p.locator('#city-reply')).to_contain_text('Vijayawada')
        p.locator('#brief-open').click()
        p.locator('#brief-query').fill('Find Rust projects under 2 hours')
        expect(p.locator('#watch-save')).to_be_disabled()
        p.locator('#brief-local').click()
        expect(p.locator('#brief-status')).to_contain_text('Local filters applied')
        p.locator('#watch-save').click()
        expect(p.locator('#brief-status')).to_contain_text('Watching for new matches')
        p.locator('#watch-save').click()
        expect(p.locator('#brief-status')).to_contain_text('Already watching')
        p.keyboard.press('Escape')
        expect(p.locator('#watch-list>div')).to_have_count(1)
        expect(p.locator('#watch-status')).to_contain_text('0 new')
        p.reload()
        expect(p.locator('#watch-panel')).to_be_visible()
        p.locator('#country').select_option('AU')
        expect(p.locator('#map-state')).to_contain_text('Australia',timeout=15000)
        for mins in [120,90]:
            pid=act('create',name=name+str(mins),brief='Synthetic private-free brief',skill='Rust',task='Test watch',minutes=mins,done='Pass',publish=True)['id']
            act('hub',id=pid,revision=1,hub='Vijayawada',confirm=True)
        p.locator('#scout-refresh').click()
        expect(p.locator('#watch-status')).to_contain_text('1 new',timeout=18000)
        p.locator('#watch-list .all-matches').click()
        expect(p.locator('#watch-items')).to_contain_text(name+'90')
        expect(p.locator('#watch-items')).not_to_contain_text(name+'120')
        expect(p.locator('#watch-read')).to_be_hidden()
        p.keyboard.press('Escape')
        expect(p.locator('#watch-status')).to_contain_text('1 new')
        p.locator('#watch-list button').first.click()
        expect(p.locator('#watch-items')).to_contain_text(name+'90')
        expect(p.locator('#watch-items')).not_to_contain_text(name+'120')
        p.locator('#watch-read').click()
        expect(p.locator('#watch-status')).to_contain_text('0 new')
        p.reload()
        expect(p.locator('#opening-list')).to_contain_text(name+'90',timeout=15000)
        expect(p.locator('#watch-status')).to_contain_text('0 new')
        saved=p.evaluate("sessionStorage.getItem('build4real.watches.v1')")
        assert name not in saved and 'Find Rust' not in saved
        p.locator('#watch-list button').last.click()
        expect(p.locator('#watch-panel')).to_be_hidden()
        assert not p.evaluate("sessionStorage.getItem('build4real.watches.v1')")
        p.evaluate("""raw=>{
          const rows=JSON.parse(raw)
          rows[0].expires=Date.now()-1
          sessionStorage.setItem('build4real.watches.v1',JSON.stringify(rows))
        }""",saved)
        p.reload()
        expect_map_overview(p)
        expect(p.locator('#watch-panel')).to_be_hidden()
        assert not p.evaluate("sessionStorage.getItem('build4real.watches.v1')")
        assert not errors and not calls,(errors,calls)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        b.close()
finally:
    if owner.cookies:act('delete',confirm=True)
print('PASS watch scope, time limit, reload, duplicate prevention, acknowledgement, privacy and stop')
