"""Slow initial geometry must not lose a Workspace filter or revive a closed map."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,button

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    try:
        p=browser.new_page(viewport=dict(width=390,height=844),reduced_motion='reduce')
        pending=[]
        p.route('**/assets/land.geojson',lambda route:pending.append(route),times=1)
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        opener=button(p,'Map jobs and referrals')
        expect(opener).to_be_visible()
        assert not pending and not p.locator('#atlas canvas').count()
        opener.click()
        expect(p.locator('#desk-map-note')).to_contain_text('Loading map')
        p.keyboard.press('Escape')
        expect(p.locator('#desk-map')).to_be_hidden()
        opener.click()
        p.locator('#desk-map-city').select_option('Hyderabad')
        item=p.locator('#desk-map-list article').first
        expect(item).to_contain_text('Hyderabad')
        handle=item.element_handle()
        assert len(pending)==1
        pending.pop().continue_()
        host=p.locator('#desk-atlas')
        expect(host).to_have_attribute('data-ready','true',timeout=30000)
        expect(host.locator('canvas')).to_have_count(1)
        assert handle.evaluate('el=>el.isConnected')
        expect(p.locator('#desk-map-city')).to_have_value('Hyderabad')
        expect(p.locator('#desk-map-note')).not_to_contain_text('Loading map')
        p.keyboard.press('Escape')
        expect(host.locator('canvas')).to_have_count(0)
        print('PASS delayed map startup, close and reopen, preserved city and result nodes, cleanup')
    finally:
        browser.close()
