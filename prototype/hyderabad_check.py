from screening_ui_check import api,HOME
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-webgl'])
    page=browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack or str(e)))
    page.on('console',lambda m:print(m.text[:180],flush=True) if m.type=='error' else None)

    page.goto('http://127.0.0.1:8746/#world',wait_until='domcontentloaded')
    for i,name in enumerate(['Zenoti','Redwood Software','Accordion India','Microsoft','Amazon','Wipro','Oracle']):
        if i:page.locator('#hyd-dock button').nth(i).click()
        try:
            expect(page.locator('#city-tour output')).to_contain_text('Street approach',timeout=90000)
            expect(page.locator('.city-actors.models-ready')).to_be_visible(timeout=30000)
            expect(page.locator('.hyd-pin')).to_have_text(name)
            assert int(page.locator('.city-actors').get_attribute('data-facades') or 0)>0
            expect(page.locator('#hyd-dock details a').first).to_have_attribute('href',__import__('re').compile('^https://'),timeout=15000)
            print(name,page.locator('#hyd-dock summary').inner_text(),flush=True)
            assert page.locator('.city-actors').get_attribute('data-traffic') is not None
            assert int(page.locator('.city-actors').get_attribute('data-street-details') or 0)>0
        finally:
            print(name,page.locator('#city-tour output').inner_text(),page.locator('.city-actors').get_attribute('data-facades'),flush=True)
            page.screenshot(path='research/hyd-'+str(i)+'.png',timeout=60000)
    api(page,'start',alias='Demo Deccan',adult=True,consent=True)
    try:
        api(page,'agent_memory',skill='Python',interest='Business Associate',years=2,project='I tested local data transformations.')
        page.reload(wait_until='domcontentloaded')
        expect(page.locator('.city-actors.models-ready')).to_be_visible(timeout=90000)
        page.emulate_media(reduced_motion='no-preference')
        actors=page.locator('.city-actors')
        expect(actors).to_have_attribute('data-destination','Accordion India',timeout=100000)
        actor=page.locator('.city-bot').first
        start=actor.get_attribute('data-anchor')
        expect(page.locator('.city-destination')).to_contain_text('Street arrival',timeout=60000)
        assert start!=actor.get_attribute('data-anchor')
        assert not errors,errors
        print('PASS autonomous Hyderabad skill match and street arrival',flush=True)
    finally:
        api(page,'delete')
        browser.close()
