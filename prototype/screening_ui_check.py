"""A provider and an applicant in separate Chrome sessions, using fictional records."""
from playwright.sync_api import sync_playwright,expect
from screening_check import BASE, ORIGIN, ROLE

HOME = BASE.removesuffix('/api/')
NOTE='I tested missing units, empty reports and Celsius conversions.'
HIDDEN='Private debugging detail used only to check isolation'


def button(p,name):
    return p.get_by_role('button',name=name,exact=True)


def submit(p):
    p.locator('#fields [name=confirm]').check()
    p.locator('#fields [type=submit]').click()
    expect(p.locator('#editor')).to_be_hidden()


def api(p,op,**fields):
    result=p.request.post(BASE+'workspace',headers=ORIGIN,data=dict(op=op,confirm=True,**fields))
    assert result.ok,(op,result.status)


def run(browser):
    candidate, provider=[browser.new_page(viewport={'width':w,'height':960},reduced_motion='reduce') for w in (1440,390)]
    calls, errors, signed=[],[],[]
    try:
        for page,name in [(candidate,'DemoFox'),(provider,'DemoOwl')]:
            page.set_default_timeout(20000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:calls.append(r.url))
            api(page,'start',alias=name,adult=True,consent=True)
            signed.append(page)
            page.goto(HOME+'/#workspace')
            expect(button(page,'Set up my agent')).to_be_visible()
            expect(button(page,'Offer a referral')).to_have_count(0)
        button(candidate,'Set up my agent').click()
        fields=candidate.locator('#fields')
        fields.locator('[name=skill]').select_option('Python')
        fields.locator('[name=interest]').fill('Trainee')
        fields.locator('[name=years]').fill('1')
        fields.locator('[name=project]').fill('I built a weather report viewer in Python.')
        fields.locator('summary').click()
        fields.locator('[name=testing]').fill(NOTE)
        fields.locator('[name=debugging]').fill(HIDDEN)
        submit(candidate)
        expect(button(candidate,'Edit preferences')).to_be_visible()
        for topic in ('testing','ownership'):
            provider.locator('.reftabs button').filter(has_text='My offers').click()
            button(provider,'Offer a referral').click()
            panel=provider.locator('#fields')
            for key,value in [('job',ROLE),('skill','Python'),('topic',topic)]:
                panel.locator('[name='+key+']').select_option(value)
            submit(provider)
            expect(button(provider,'Stop offering')).to_be_visible()
            candidate.reload()
            button(candidate,'Review match').click()
            expect(fields).not_to_contain_text(NOTE)
            submit(candidate)
            expect(button(candidate,'Preview answer')).to_be_visible()
            provider.reload()
            expect(provider.locator('.refpanel')).to_contain_text('Waiting for a reply')
            expect(button(provider,'Approve introduction')).to_have_count(0)
            button(candidate,'Preview answer').click()
            if topic=='testing':
                expect(fields).to_contain_text(NOTE)
                expect(fields).not_to_contain_text(HIDDEN)
                candidate.keyboard.press('Escape')
                expect(candidate.locator('#editor')).to_be_hidden()
                expect(fields).to_be_empty()
                provider.reload()
                expect(provider.locator('.refpanel')).to_contain_text('Waiting for a reply')
                expect(provider.locator('.refpanel')).not_to_contain_text(NOTE)
                button(candidate,'Preview answer').click()
                submit(candidate)
            else:
                expect(candidate.locator('.refpanel')).to_contain_text('No matching project note')
                button(candidate,'Add private note').click()
                own='I implemented the temperature conversion screen.'
                fields.locator('[name=body]').fill(own)
                submit(candidate)
                button(candidate,'Preview answer').click()
                expect(fields).to_contain_text(own)
                expect(fields).not_to_contain_text(NOTE)
                candidate.keyboard.press('Escape')
                provider.reload()
                expect(provider.locator('.refpanel')).to_contain_text('Waiting for a reply')
                expect(provider.locator('.refpanel')).not_to_contain_text(own)
                button(candidate,'Skip question').click()
                submit(candidate)
            provider.reload()
            expect(button(provider,'Approve introduction')).to_be_visible()
            expect(provider.locator('.refpanel')).to_contain_text(NOTE if topic=='testing' else 'Question skipped')
            expect(provider.locator('.refpanel')).not_to_contain_text(HIDDEN)
            for page in (candidate,provider):
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if topic=='testing':
                candidate.screenshot(path='research/screening-workspace.png')
                provider.screenshot(path='research/screening-mobile.png',full_page=True)
            button(provider,'Approve introduction').click()
            submit(provider)
            expect(button(provider,'Write message')).to_have_count(0)
            button(candidate,'Approve introduction').click()
            submit(candidate)
            expect(button(candidate,'Write message')).to_be_visible()
            provider.locator('.reftabs button').last.click()
            provider.once('dialog',lambda dialog:dialog.accept())
            button(provider,'Stop offering').click()
            expect(button(provider,'Stop offering')).to_have_count(0)
        assert not errors,errors
        assert not any('/api/ai/' in url or not url.startswith(('http://127.0.0.1:','blob:','data:')) for url in calls)
        print('PASS browser question, preview cancellation, exact answer, missing evidence, mutual approval, no external requests')
    finally:
        for page in signed:
            api(page,'delete')


if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw.chromium.launch(channel='chrome'))
