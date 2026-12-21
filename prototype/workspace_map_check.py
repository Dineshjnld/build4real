"""Read-only local map checks with and without WebGL."""
import json
from playwright.sync_api import sync_playwright, expect
from screening_ui_check import HOME, button

with sync_playwright() as pw:
    for fallback in (False,True):
        browser=pw.chromium.launch(channel='chrome',args=['--disable-webgl'] if fallback else [])
        p=browser.new_page(viewport={'width':390 if fallback else 1440,'height':950},reduced_motion='reduce')
        p.set_default_timeout(12000)
        errors,requests=[],[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:requests.append((r.method,r.url,r.post_data,r.headers.get('cookie'))))
        p.goto(HOME+'/#workspace')
        expect(p.locator('#atlas canvas')).to_have_count(0)
        button(p,'Map jobs and referrals').click()
        expect(p.locator('#map-state')).to_contain_text('Project hubs' if not fallback else 'Map unavailable',timeout=20000)
        d=p.locator('#desk-map')
        expect(d).to_be_visible()
        expect(p.locator('#desk-map-mode')).to_have_value('roles')
        if not fallback:
            expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true')
            expect(p.locator('.match-pin').first).to_be_visible()
        else:
            expect(p.locator('#desk-map-note')).to_contain_text('Map unavailable')
        p.locator('#desk-map-country').select_option('IN')
        expect(p.locator('#desk-map-list')).not_to_contain_text('London')
        p.locator('#desk-map-city').select_option('Kakinada')
        expect(p.locator('#desk-map-list')).to_contain_text('Knight21 Digi Hub')
        assert d.evaluate('el=>el.scrollWidth<=el.clientWidth')
        p.keyboard.press('Escape')
        expect(d).to_be_hidden()
        expect(p.locator('#desk-atlas canvas')).to_have_count(0)
        field=p.get_by_role('searchbox',name='Ask your workspace agent')
        field.fill('Map Python roles')
        field.press('Enter')
        expect(p.locator('#desk-map-mode')).to_have_value('filtered')
        expect(p.locator('#desk-map-list article').first).to_be_visible()
        if not fallback:
            expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true')
            p.screenshot(path='research/workspace-map.png')
            p.set_viewport_size({'width':390,'height':900})
            p.wait_for_function("""() => {
                const host=document.getElementById('desk-atlas')
                const count=Array.from(host.querySelectorAll('.match-pin')).reduce((n,b)=>n+parseInt(b.textContent),0)
                return host.clientWidth<390 && host.querySelector('canvas').clientWidth===host.clientWidth &&
                       count===document.querySelectorAll('#desk-map-list article').length
            }""",timeout=6000)
            assert d.evaluate('el=>el.scrollWidth<=el.clientWidth')
            p.screenshot(path='research/workspace-map-mobile.png')
        assert not errors,errors
        for method,url,body,cookie in requests:
            if method=='POST':
                assert not cookie
                if url=='http://127.0.0.1:8748/status':
                    assert body=='status'
                else:
                    assert url=='http://127.0.0.1:8748/map-labels'
                    payload=json.loads(body)
                    assert list(payload)==['bounds']
                    bounds=payload['bounds']
                    assert len(bounds)==4 and all(isinstance(n,(int,float)) for n in (bounds.values() if isinstance(bounds,dict) else bounds))
            else:
                assert url.startswith(('http://127.0.0.1:','blob:','data:')) and '/api/ai/' not in url
        print('PASS country, city, scoped map search, cleanup, read-only browser. WebGL disabled:',fallback)
        browser.close()
