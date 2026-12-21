"""Local-only interaction checks for the assistant, map and consent boundary."""
import json, sys
from playwright.sync_api import sync_playwright, expect
from screening_ui_check import BASE, HOME, api, button, submit
from accessibility_check import AXE, RUN, OUT


def check(browser,engine):
    page=browser.new_page(viewport=dict(width=1366,height=800),reduced_motion='reduce')
    page.set_default_timeout(25000)
    page.set_default_navigation_timeout(60000)
    q=page.locator
    bot,dialog,entry=q('#bot'),q('#desk-map'),q('#ns-input')
    errors,actions,disclosures=[],[],[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/api/ai/**',lambda route:route.abort())
    def monitor(req):
        if req.url.startswith(('blob:','data:')):return
        if req.url=='http://127.0.0.1:8748/map-labels' and req.method=='POST':
            bounds=json.loads(req.post_data)
            if set(bounds)!= {'bounds'} or not all(isinstance(n,(float,int)) for n in bounds['bounds']):
                disclosures.append('unexpected map payload')
            return
        if req.url=='http://127.0.0.1:8748/status' and req.method=='POST' and req.post_data=='status':return
        # Selecting India populates the public region picker with an empty lookup.
        if req.url=='http://127.0.0.1:8748/india' and req.method=='POST' and req.post_data=='{}':return
        if '/api/ai/' in req.url or '/evidence' in req.url or not req.url.startswith(HOME+'/'):
            disclosures.append('unexpected endpoint '+req.url.split('?')[0][:50])
        body=req.post_data or '' if req.method=='POST' else ''
        if any(word in req.url+body for word in ['SecretWatchNote','Watch%20jobs','UnknownCity','PrivateCheckDemo']):
            disclosures.append('private content')
        if req.method=='POST':
            if req.url==BASE+'workspace':actions.append(json.loads(body))
            else:disclosures.append('unexpected post')
    def audit(width,height):
        page.set_viewport_size(dict(width=width,height=height))
        page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
        for selector in ['#ns-input','#ns-send','#bot .bot-head form button','#ask-map']:
            expect(q(selector)).to_be_in_viewport(ratio=1)
        issues=bot.evaluate("""el=>[el,...el.querySelectorAll('.bot-head h2,.bot-head button,.ask-choices button,.ns-inputbar button')].filter(e=>e.offsetHeight && (e.scrollWidth>e.clientWidth+2 || (e.closest('.bot-head') && e.offsetHeight>48))).map(e=>e.tagName)""")
        assert not issues,(width,issues)
        if engine=='chrome' and width in [1366,390,320]:
            page.screenshot(path=OUT/f'navigator-{width}.png')
            checks=page.evaluate(RUN)
            assert not checks['violations'],checks['violations']
    api(page,'start',alias='AtlasGuide',adult=True,consent=True)
    try:
        api(page,'agent_memory',skill='Flutter',interest='Developer',years=1,project='PrivateCheckDemo',testing='SecretWatchNote')
        page.on('request',monitor)
        page.goto(HOME+'/#discover',wait_until='domcontentloaded')
        q('#country').select_option('IN')
        q('#ask').click()
        expect(entry).to_be_focused()
        expect(q('[data-example=compare]')).to_be_enabled()
        if engine=='chrome':page.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        for w,h in [(1366,800),(1024,768),(820,1180),(844,390),(320,568),(360,740),(390,844)]:audit(w,h)
        q('[data-example=watch]').click()
        expect(q('#ns-send')).to_have_text('Preview watch')
        expect(q('#ask-result')).to_have_text('Schedule preview')
        entry.fill('Watch jobs in Kakinada and UnknownCity')
        entry.press('Shift+Enter')
        expect(q('#ask-delivery')).to_contain_text('Choose cities')
        expect(bot).to_be_visible()
        entry.fill('Monitor referrals in Nellore and delete')
        q('#ns-send').click()
        expect(q('#ask-delivery')).to_contain_text('Try')
        q('[data-example=compare]').click()
        expect(q('#ns-send')).to_have_text('Compare cities')
        draft='Compare Kakinada and Nellore'
        entry.fill(draft)
        entry.press('Enter')
        expect(dialog).to_be_visible()
        assert page.url==HOME+'/#workspace'
        expect(dialog.locator('.compare-place-name')).to_have_text(['Kakinada','Nellore'])
        button(dialog,'Back to Ask AI').click()
        expect(entry).to_be_focused()
        expect(entry).to_have_value(draft)
        assert page.url==HOME+'/#discover'
        expect(q('#country')).to_have_value('IN')
        entry.fill('Watch jobs in Kakinada and Nellore')
        q('#ask-map').click()
        expect(dialog).to_be_visible()
        button(dialog,'Review schedule').click()
        expect(q('#editor')).to_be_visible()
        page.keyboard.press('Escape')
        expect(q('#editor')).to_be_hidden()
        page.keyboard.press('Escape')
        expect(entry).to_be_focused()
        expect(entry).to_have_value('Watch jobs in Kakinada and Nellore')
        assert not actions and not disclosures,(len(actions),disclosures)
        page.keyboard.press('Escape')
        q('#ask').click()
        entry.fill('Withdraw my answer SecretWatchNote')
        q('#ask-map').click()
        expect(q('#ask-delivery')).to_contain_text('Kept private')
        entry.press('Shift+Enter')
        expect(bot).to_be_visible()
        entry.fill('Review my shared answers')
        expect(q('#ask-delivery')).to_contain_text('Private workspace')
        q('#ns-send').click()
        expect(q('.desk-search input')).to_have_value('My shared answers')
        expect(q('.refpanel')).to_contain_text('0 shared')
        assert not actions and not disclosures,(actions,disclosures)
        expect(q('.refdesk')).to_be_visible()
        q('#ask').click()
        entry.fill('Map my job picks')
        q('#ns-send').click()
        expect(q('#desk-map-mode')).to_have_value('picks')
        page.keyboard.press('Escape')
        expect(entry).to_be_focused()
        assert page.url==HOME+'/#workspace'
        page.set_viewport_size(dict(width=1366,height=800))
        entry.fill('Watch jobs in Kakinada and Nellore')
        if engine=='chrome':page.screenshot(path=OUT/'navigator-watch.png')
        q('#ns-send').click()
        button(dialog,'Review schedule').click()
        assert not actions
        submit(page)
        expect(dialog).to_be_hidden()
        expect(q('[data-schedule=jobs]')).to_contain_text('Kakinada, Nellore')
        expect(bot).to_be_hidden()
        assert len(actions)==1 and actions[0]['op']=='save_schedule' and actions[0]['confirm'] is True
        assert not disclosures and not errors,(disclosures,errors)
        print('PASS',engine,'Ask AI, seven viewports, examples, invalid inputs, private maps, draft and filter retention, cancel, confirmed schedule, no model or third-party requests')
    finally:
        api(page,'delete')
        page.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        check(browser,engine)
        browser.close()
