"""Verify live updates across isolated sessions without manual refresh."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME, ROLE, button, api, submit


def run(browser):
    a,b,c=[browser.new_page(reduced_motion='reduce') for _ in range(3)]
    created,errors=[],[]
    outsider=[]
    try:
        for p,alias in [(a,'Fox'),(b,'Owl'),(c,'Jay')]:
            p.set_default_timeout(8000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            api(p,'start',adult=True,consent=True,alias=alias)
            created.append(p)
            p.goto(HOME+'/#workspace')
            expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=9000)
        c.on('request',lambda r:outsider.append(r.url) if r.url.endswith('/api/referrals') else None)
        api(a,'agent_memory',interest='Trainee',skill='Python',years=1,project='Weather app',testing='Checked a storm forecast.')
        expect(button(a,'Edit preferences')).to_be_visible()
        button(a,'Edit preferences').click()
        draft=a.locator('#fields [name=project]')
        draft.fill('Unsent work')
        api(b,'offer_referral',job=ROLE,skill='Python',years=1,topic='testing')
        expect(a.locator('#inbox-sync')).to_have_text('Update pending')
        expect(draft).to_have_value('Unsent work')
        a.keyboard.press('Escape')
        button(a,'Review match').click()
        expect(a.locator('#fields')).to_contain_text('Weather app')
        submit(a)
        expect(b.locator('.refpanel')).to_contain_text('Waiting for a reply')
        button(a,'Preview answer').click()
        submit(a)
        expect(b.locator('.refpanel')).to_contain_text('Checked a storm forecast.')
        button(b,'Approve introduction').click()
        submit(b)
        expect(a.locator('.refpanel')).to_contain_text('Other member approved')
        button(a,'Approve introduction').click()
        submit(a)
        button(b,'Write message').click()
        b.locator('#fields [name=body]').fill('Happy to help')
        submit(b)
        expect(a.locator('.refpanel')).to_contain_text('Owl — Happy to help')
        a.once('dialog',lambda d:d.accept())
        button(a,'Close request').click()
        expect(b.locator('.refpanel')).not_to_contain_text('Checked a storm forecast.')
        expect(button(b,'Write message')).to_have_count(0)
        expect(c.locator('.refpanel')).not_to_contain_text('Weather app')
        assert not outsider,outsider
        assert not errors,errors
        print('PASS live offer, draft protection, request, screening, approval, message, withdrawal and third-account isolation')
    finally:
        for p in created:
            api(p,'delete')


if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw.chromium.launch(channel='chrome'))
