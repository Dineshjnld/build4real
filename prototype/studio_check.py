"""Local browser tests for scout runs, data minimisation and decisions."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,api,button
from screening_check import BASE,ROLE

OUT=Path(__file__).resolve().parents[1]/'research'
SECRET='Demo evidence, private to its owner'


def run(browser,engine):
    p=browser.new_page(viewport=dict(width=1440,height=940),reduced_motion='reduce')
    provider=browser.new_context()
    p.set_default_timeout(18000)
    errors=[]
    calls=[]
    signed=False
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:calls.append((r.method,r.url)))
    p.goto(HOME+'/#workspace',wait_until='domcontentloaded',timeout=40000)
    log=p.locator('.trace-history')
    info=p.locator('.flow-inspector')
    field=p.get_by_role('searchbox',name='Ask your workspace agent')
    try:
        expect(p.locator('.flow-node')).to_have_count(4)
        expect(info).to_contain_text('Market overview')
        expect(p.locator('.scout-grid')).to_be_visible()
        button(p,'Graph').click()
        expect(p.locator('.scout-grid')).to_be_visible()
        button(p,'Opportunity scout').click()
        expect(p.locator('.scout-grid')).to_be_hidden()
        expect(p.locator('.desk-prompt')).to_be_visible()
        expect(p.locator('.market-rail')).to_be_visible()
        expect(field).to_be_visible()
        button(p,'Graph').click()
        expect(p.locator('.scout-grid')).to_be_visible()
        p.locator('.fn-feed').click()
        expect(info).to_contain_text('24 hours')
        button(p,'Back to overview').click()
        expect(p.locator('.fn-feed')).to_be_focused()
        p.locator('.fn-screen').click()
        expect(info).to_contain_text('active preferences')
        button(p,'Set up profile').click()
        expect(p.locator('#editor')).to_be_visible()
        p.keyboard.press('Escape')
        field.fill('Keep my search draft')
        button(p,'Run scout').click()
        expect(p.locator('.flow-caption')).to_contain_text('Scout refreshed',timeout=18000)
        expect(field).to_have_value('Keep my search draft')
        button(p,'Runs').click()
        expect(log.locator('option')).to_have_count(2)
        log.select_option('1')
        expect(info).to_contain_text('Saved summary')
        expect(p.locator('.trace-row')).to_have_count(3)
        expect(p.locator('.trace-row').nth(1)).to_contain_text('Off')
        if engine=='chrome':
            for _ in range(8):
                previous=p.locator('.scout-studio').element_handle()
                button(p,'Run scout').click()
                previous.wait_for_element_state('hidden',timeout=18000)
            expect(log.locator('option')).to_have_count(9)
            p.route('**/api/workspace',lambda r:r.abort(),times=1)
            button(p,'Run scout').click()
            expect(p.locator('#feedback')).to_contain_text('Showing previous results')
            expect(log.locator('option')).to_have_count(9)
            expect(button(p,'Run scout')).to_be_enabled()
        assert not any('/api/ai/' in url or method=='POST' and '/workspace' in url for method,url in calls)
        api(p,'start',adult=True,consent=True,alias='CobaltDemo')
        signed=True
        api(provider,'start',adult=True,consent=True,alias='DemoReferrer')
        api(provider,'offer_referral',job=ROLE,skill='Python',years=0)
        api(p,'agent_memory',skill='Python',years=1,project=SECRET,interest='Trainee')
        p.locator('#reload').click()
        expect(button(p,'Review match')).to_be_visible(timeout=16000)
        expect(p.locator('.scout-studio')).not_to_contain_text(SECRET)
        expect(info).to_contain_text('referral match')
        button(p,'Runs').click()
        expect(log.locator('option')).to_have_count(1)
        button(p,'Run scout').click()
        expect(log.locator('option')).to_have_count(2,timeout=18000)
        log.select_option('1')
        expect(info).to_contain_text('Saved summary')
        expect(p.locator('.trace-row').nth(1)).not_to_contain_text('Off')
        for w,h in [(1440,940),(1024,740),(844,390),(390,844),(320,568)]:
            p.set_viewport_size(dict(width=w,height=h))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
            if engine=='chrome' and w in (390,1440):
                p.evaluate('scrollTo(0,0)')
                p.screenshot(path=OUT/f'scout-runs-{w}.png')
        button(p,'Graph').click()
        p.locator('.fn-screen').click()
        expect(info).to_contain_text('keyword')
        button(p,'Explain criteria').click()
        expect(p.locator('.refpanel')).to_contain_text('Meets all three criteria')
        button(p,'Clear search').click()
        field.fill('Python roles')
        field.press('Enter')
        p.locator('.fn-rank').click()
        button(p,'Map this search').click()
        expect(p.locator('#desk-map-mode')).to_have_value('filtered')
        p.keyboard.press('Escape')
        button(p,'Run scout').click()
        expect(p.locator('.flow-caption')).to_contain_text('Scout refreshed',timeout=18000)
        expect(field).to_have_value('Python roles')
        expect(p.locator('.refpanel')).to_contain_text('Results for')
        revision=p.request.get(BASE+'referrals').json()['memory']['revision']
        api(p,'set_matching',paused=True,revision=revision)
        p.locator('#reload').click()
        expect(p.locator('.fn-screen')).to_contain_text('Paused')
        button(p,'Runs').click()
        expect(log.locator('option')).to_have_count(1)
        expect(p.locator('.trace-row').last).to_contain_text('Off')
        assert not errors and not any('/api/ai/' in url for method,url in calls),errors
        print('PASS',engine,'graph inspector, focus, draft, rerun, trace isolation, match, map drill-down, pause and zero model calls')
    finally:
        if signed:api(p,'delete')
        if provider.cookies():api(provider,'delete')
        provider.close()
        p.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        run(browser,engine)
        browser.close()
