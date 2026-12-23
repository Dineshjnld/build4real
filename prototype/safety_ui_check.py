"""Two independent users. No external calls or live applications."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,ROLE,button,api,submit

OUT=Path(__file__).resolve().parents[1]/'research'


def run(browser):
    pages=[browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce') for w,h in [(1440,995),(390,844)]]
    a,b=pages
    signed,errors,external=[],[],[]
    try:
        for page,name in zip(pages,['Cloud Demo','Ocean Demo']):
            page.set_default_timeout(7000)
            page.on('pageerror',lambda err:errors.append(str(err)))
            page.on('request',lambda r:external.append(r.url) if not r.url.startswith((HOME+'/','data:','blob:')) and r.url!='http://127.0.0.1:8748/status' else None)
            api(page,'start',alias=name,adult=True,consent=True)
            signed.append(page)
        api(a,'agent_memory',skill='Python',interest='Trainee',years=1,project='A Python tool that checks weather reports for missing units.')
        api(b,'offer_referral',job=ROLE,skill='Python',years=0)
        a.goto(HOME+'/#workspace')
        button(a,'Review match').click()
        submit(a)
        expect(button(a,'Approve introduction')).to_be_visible()
        b.goto(HOME+'/#workspace')
        b.locator('#workspace-theme').click()
        for p in [b,a]:
            button(p,'Approve introduction').click()
            submit(p)
        expect(button(b,'Track outcome')).to_be_visible()
        button(a,'Track outcome').click()
        a.locator('#fields [name=stage]').select_option('Interviewing')
        submit(a)
        expect(button(a,'Update outcome')).to_be_visible()
        expect(b.locator('.personal-outcome')).not_to_contain_text('Interviewing')
        agent=a.get_by_role('searchbox',name='Ask your workspace agent')
        agent.fill('Show my interviews')
        agent.press('Enter')
        expect(a.locator('.ref-tracker button[aria-pressed=true]')).to_contain_text('Interviewing')
        expect(a.locator('.refpanel .personal-outcome')).to_contain_text('Interviewing')
        a.evaluate('scrollTo(0,0)')
        a.screenshot(path=OUT/'referral-outcomes.png')
        agent.fill('My hired')
        agent.press('Enter')
        expect(a.locator('.refpanel')).to_contain_text('No requests in this view')
        a.locator('.ref-tracker button').click()
        expect(button(a,'Update outcome')).to_be_visible()
        button(a,'Update outcome').click()
        a.locator('#fields [name=stage]').select_option('Clear')
        submit(a)
        expect(button(a,'Track outcome')).to_be_visible()
        expect(a.locator('.ref-tracker')).to_have_count(0)
        b.locator('.ref-safety summary').click()
        button(b,'Report member').click()
        expect(b.locator('#fields [name=block]')).not_to_be_checked()
        b.locator('#fields [name=reason]').select_option('Spam')
        b.screenshot(path=OUT/'referral-safety-390.png')
        assert b.evaluate('document.body.scrollWidth<=innerWidth && document.querySelector("#editor").scrollWidth<=document.querySelector("#editor").clientWidth')
        submit(b)
        expect(b.locator('.ref-receipts')).to_contain_text('Awaiting review')
        expect(a.locator('.ref-receipts')).to_have_count(0)
        expect(button(a,'Write message')).to_be_visible()
        b.locator('.ref-safety summary').click()
        button(b,'Block member').click()
        b.keyboard.press('Escape')
        expect(button(b,'Write message')).to_be_visible()
        button(b,'Block member').click()
        submit(b)
        expect(button(b,'Unblock')).to_be_visible()
        expect(button(a,'Write message')).to_have_count(0)
        expect(a.locator('.ref-receipts')).to_have_count(0)
        button(b,'Unblock').click()
        submit(b)
        expect(button(b,'Unblock')).to_have_count(0)
        a.locator('.reftabs button').filter(has_text='Referral offers').click()
        expect(button(a,'Review match')).to_be_visible()
        a.locator('.ref-safety summary').click()
        button(a,'Report member').click()
        a.locator('#fields [name=reason]').select_option('Other')
        a.locator('#fields [name=block]').check()
        submit(a)
        expect(button(a,'Unblock')).to_be_visible()
        expect(button(a,'Review match')).to_have_count(0)
        assert not errors and not external,(errors,external)
        print('PASS browser outcome search, privacy, mobile report, cancel, block, live refresh, unblock and combined report')
    finally:
        for p in signed:
            api(p,'delete')


if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw.chromium.launch(channel='chrome'))
