from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    for width in (1366,375):
        page=browser.new_page(viewport={'width':width,'height':900})
        external=[]
        tiles=[]
        errors=[]
        page.on('request',lambda r:external.append(r.url) if r.url.startswith('https:') else None)
        page.on('response',lambda r:tiles.append(r.url) if r.ok and '/planet/' in r.url else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto('http://127.0.0.1:8746/')
        page.locator('#suggested button').filter(has_text='Hyderabad').click()
        expect(page.locator('#map-state')).to_contain_text('Hyderabad',timeout=20000)
        labels=page.locator('.city-labels span')
        expect(labels.first).to_be_visible(timeout=10000)
        assert not external,external
        toggle=page.locator('#streets')
        page.locator('.street-option summary').click()
        expect(page.locator('#street-info')).to_be_visible()
        assert not external
        if width==375:
            page.route('https://tiles.openfreemap.org/**',lambda route:route.abort())
        toggle.check()
        status=page.locator('#street-info')
        if width==375:
            expect(status).to_contain_text('unavailable',timeout=15000)
            expect(toggle).not_to_be_checked()
        else:
            expect(status).to_contain_text('streets on',timeout=50000)
            expect(labels).to_have_count(0)
            print('Requests',len(external),'tiles',len(tiles),flush=True)
            assert tiles and all(u.startswith('https://tiles.openfreemap.org/') for u in external)
            page.screenshot(path='research/streets.png')
            toggle.uncheck()
            expect(status).to_contain_text('receives your IP')
        expect(labels.first).to_be_visible(timeout=10000)
        page.locator('#fit').click()
        expect(page.locator('#map-state')).to_contain_text('Project hubs')
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.close()
    browser.close()
print('PASS opt-in, street tiles, local reset and unavailable provider')
