"""Verify the actual Access panel and two-party disclosure flow in a browser."""
import json
import sys
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,BASE,ROLE,api,button,submit,NOTE,HIDDEN
from accessibility_check import AXE,OUT,RUN


def run(browser,engine):
    applicant,provider=[browser.new_page(viewport=dict(width=width,height=880),reduced_motion='reduce')
                        for width in (1440,390)]
    p=applicant
    errors,calls,scans,signed=[],[],{},[]
    events=[]
    def log_event(page,kind,url):
        if url.startswith(BASE):
            events.append((page==p,kind,url.removeprefix(BASE).split('?')[0]))
    try:
        for page in (p,provider):
            page.set_default_timeout(20000)
            page.on('pageerror',lambda e:errors.append((str(e),events[-8:])))
            page.on('requestfailed',lambda r,pg=page:log_event(pg,r.failure,r.url))
            page.on('request',lambda r,pg=page:log_event(pg,r.method,r.url))
            page.on('response',lambda res,pg=page:log_event(pg,res.status,res.url))
            page.on('request',lambda r:calls.append(r.url))
        p.goto(HOME+'/#workspace')
        button(p,'Access').click()
        expect(button(p,'Create demo profile')).to_be_visible()
        expect(p.get_by_role('switch')).to_have_count(0)
        for page,name in ((p,'Demo candidate'),(provider,'Demo employee')):
            api(page,'start',alias=name,adult=True,consent=True)
            signed.append(page)
        api(provider,'offer_referral',job=ROLE,skill='Python',years=0,topic='testing')
        api(p,'agent_memory',skill='Python',interest='Trainee',years=2,project='Demo weather app',testing=NOTE,debugging=HIDDEN)
        p.reload()
        expect(button(p,'Review match')).to_be_visible(timeout=18000)
        button(p,'Access').click()
        panel=p.locator('.access-panel')
        expect(panel).to_be_visible()
        expect(panel).not_to_contain_text(NOTE)
        expect(panel).not_to_contain_text(HIDDEN)
        assert not any('/evidence' in url for url in calls)
        jobs=p.get_by_role('switch',name='Job matching')
        offers=p.get_by_role('switch',name='Referral checks')
        drafts=p.get_by_role('switch',name='Private drafts')
        jobs.focus()
        jobs.press('Space')
        expect(jobs).not_to_be_checked()
        expect(jobs).to_be_focused()
        expect(button(p,'Review match')).to_be_visible()
        if engine=='chrome':
            p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        for width,height in [(1440,900),(1280,720),(1024,768),(991,690),(844,390),(768,1024),(430,932),(390,844),(360,740),(320,568)]:
            p.set_viewport_size(dict(width=width,height=height))
            p.evaluate('scrollTo(0,0)')
            expect(panel).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            assert p.evaluate("""() => Array.from(document.querySelectorAll('.access-panel button,.scout-top button')).every(b=>{
                const r=b.getBoundingClientRect()
                return r.left>=0 && r.right<=innerWidth && r.height>=32 && b.scrollWidth<=b.clientWidth+1
            })"""),width
            if engine=='chrome' and width in (1440,390):
                for theme in ('light','dark'):
                    p.screenshot(path=OUT/f'access-{theme}-{width}.png')
                    scans[f'{theme}-{width}']=p.evaluate(RUN)
                    p.locator('#workspace-theme').click()
        p.set_viewport_size(dict(width=390,height=844))
        offers.click()
        expect(offers).not_to_be_checked()
        expect(button(p,'Review match')).to_have_count(0)
        button(p,'Graph').click()
        p.locator('.fn-screen').click()
        expect(p.locator('.flow-inspector')).to_contain_text('Referral checks are off')
        button(p,'Manage access').click()
        expect(panel).to_be_visible()
        button(p,'Runs').click()
        for i in (1,2):
            expect(p.locator('.trace-row').nth(i)).to_contain_text('Off')
        button(p,'Access').click()
        offers.click()
        expect(offers).to_be_checked()
        drafts.click()
        expect(drafts).not_to_be_checked()
        button(p,'Review match').click()
        submit(p)
        expect(p.locator('.refpanel')).to_contain_text('Private drafts are off')
        expect(button(p,'Preview answer')).to_have_count(0)
        button(p,'Manage tools').click()
        drafts.click()
        expect(drafts).to_be_checked()
        button(p,'Preview answer').click()
        expect(p.locator('#fields')).to_contain_text(NOTE)
        submit(p)
        expect(button(p,'Withdraw answer')).to_be_visible()
        provider.goto(HOME+'/#workspace')
        expect(provider.locator('.refpanel')).to_contain_text(NOTE)
        expect(provider.locator('.refpanel')).not_to_contain_text(HIDDEN)
        expect(button(provider,'Withdraw answer')).to_have_count(0)
        button(p,'Access').click()
        p.locator('.access-note').filter(has_text='My shared answers').click()
        disclosures=p.locator('.disclosure-row')
        expect(disclosures).to_have_count(1)
        expect(disclosures).not_to_contain_text(NOTE)
        p.locator('#ask').click()
        entry=p.locator('#ns-input')
        entry.fill('Withdraw my answer '+HIDDEN)
        entry.press('Enter')
        expect(p.locator('#ask-delivery')).to_contain_text('Kept private')
        expect(p.locator('#bot')).to_be_visible()
        entry.fill('Review my shared answers')
        expect(p.locator('#ns-send')).to_have_text('Open workspace')
        entry.press('Enter')
        expect(p.locator('#bot')).to_be_hidden()
        expect(p.locator('.desk-search input')).to_have_value('My shared answers')
        disclosures.locator('summary').press('Enter')
        expect(disclosures).to_contain_text(NOTE)
        expect(disclosures).not_to_contain_text(HIDDEN)
        disclosures.scroll_into_view_if_needed()
        p.wait_for_function("""()=>{const a=document.querySelector('#guide-float').getBoundingClientRect()
            return [...document.querySelectorAll('.agent-status,.disclosure-row .role-fit')].every(el=>{
                const b=el.getBoundingClientRect()
                return a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom})}""",timeout=3500)
        if engine=='chrome':p.screenshot(path=OUT/'shared-answers.png')
        button(p,'Withdraw answer').click()
        p.keyboard.press('Escape')
        expect(provider.locator('.refpanel')).to_contain_text(NOTE)
        button(p,'Withdraw answer').click()
        submit(p)
        expect(disclosures).to_contain_text('Withdrawn')
        expect(disclosures).not_to_contain_text(NOTE)
        expect(provider.locator('.refpanel')).to_contain_text('Answer withdrawn',timeout=15000)
        expect(provider.locator('.refpanel')).not_to_contain_text(NOTE)
        button(p,'Access').click()
        note=p.locator('[data-note=testing]')
        note.click()
        body=p.locator('#fields [name=body]')
        expect(body).to_have_value(NOTE)
        expect(button(p,'Save note')).to_be_disabled()
        body.fill('A new fictional test result')
        submit(p)
        expect(note).to_be_focused()
        note.click()
        expect(body).to_have_value('A new fictional test result')
        button(p,'Delete note').click()
        submit(p)
        expect(note).to_contain_text('Add')
        assert p.request.get(BASE+'referrals/evidence').json()['fields']=={'debugging':HIDDEN}
        events.append(('applicant','reload','workspace'))
        p.reload()
        button(p,'Access').click()
        expect(jobs).not_to_be_checked()
        expect(offers).to_be_checked()
        expect(drafts).to_be_checked()
        assert not errors and not any('/api/ai/' in url for url in calls),errors
        if scans:
            (OUT/'access-a11y.json').write_text(json.dumps(scans,indent=2),encoding='utf8')
            assert not any(scan['violations'] for scan in scans.values()),'Review access-a11y.json'
        print('PASS',engine,'guest setup, tool switches, keyboard focus, 10 layouts, trace, provider redaction, note changes and retention')
    finally:
        for page in signed:
            api(page,'delete')
        for page in (applicant,provider):
            page.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        run(browser,engine)
        browser.close()
