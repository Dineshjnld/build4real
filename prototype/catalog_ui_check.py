"""Check an indexed opening end to end without navigating to an employer."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME, button, api, submit


def run(browser):
    a,b=[browser.new_page(viewport=dict(width=w,height=940),reduced_motion='reduce') for w in (1440,390)]
    created,errors=[],[]
    try:
        for page,name in [(a,'ExampleApplicant'),(b,'ExampleEmployee')]:
            page.set_default_timeout(9000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            api(page,'start',alias=name,adult=True,consent=True)
            created.append(page)
            page.goto(HOME+'/#workspace')
            expect(page.locator('#inbox-sync')).to_have_text('Live inbox',timeout=12000)
        quick=b.get_by_role('searchbox',name='Ask your workspace agent')
        quick.fill('Flutter roles in Kakinada')
        quick.press('Enter')
        role='Knight21 Digi Hub · App Developer · Kakinada'
        expect(b.locator('.role-row').filter(has_text='App Developer').first).to_be_visible()
        expect(b.get_by_role('button',name='Offer referral for '+role)).to_have_count(0)
        expect(button(b,'Offer a referral')).to_have_count(0)
        b.locator('.reftabs button').filter(has_text='My offers').click()
        button(b,'Offer a referral').click()
        search=b.get_by_role('searchbox',name='Filter roles')
        search.fill('Kakinada Flutter')
        form=b.locator('#fields')
        form.locator('[name=job]').select_option(role)
        expect(form.locator('[name=years]')).to_have_attribute('max','1')
        expect(form.locator('a')).to_have_attribute('href','https://knight21.in/careers')
        form.locator('[name=skill]').select_option('Flutter')
        assert b.locator('#editor').evaluate('el=>el.scrollWidth<=el.clientWidth')
        b.screenshot(path='research/offer-indexed.png')
        submit(b)
        expect(button(b,'Stop offering')).to_be_visible()
        button(a,'Set up my agent').click()
        fields=a.locator('#fields')
        fields.locator('[name=skill]').select_option('Flutter')
        fields.locator('[name=interest]').fill('App Developer')
        fields.locator('[name=years]').fill('1')
        fields.locator('[name=project]').fill('I built a fictional mobile app.')
        submit(a)
        expect(button(a,'Review match')).to_be_visible()
        expect(a.locator('.refpanel')).to_contain_text('Indexed')
        a.screenshot(path='research/referral-indexed.png')
        query=a.get_by_role('searchbox',name='Ask your workspace agent')
        query.fill('map my referrals')
        query.press('Enter')
        dialog=a.locator('#desk-map')
        expect(dialog).to_be_visible()
        expect(dialog.locator('#desk-map-mode')).to_have_value('referrals')
        expect(dialog.locator('#desk-map-list')).to_contain_text('Knight21 Digi Hub')
        expect(dialog).not_to_contain_text('fictional mobile app')
        expect(dialog.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=15000)
        dialog.locator('.match-pin').first.click()
        expect(dialog.locator('#desk-map-city')).to_have_value('Kakinada')
        button(a,'Review referral').click()
        expect(dialog).to_be_hidden()
        expect(button(a,'Review match')).to_be_focused()
        button(a,'Map Kakinada').click()
        a.locator('#scout-location').click()
        button(a,'Check referrals in Kakinada').click()
        expect(a.locator('#referral-body')).to_contain_text(role)
        expect(a.locator('#referral-body')).not_to_contain_text('fictional mobile app')
        button(a,'View all matches').click()
        button(a,'Review match').click()
        expect(fields.locator('a')).to_have_attribute('href','https://knight21.in/careers')
        submit(a)
        b.locator('.reftabs button').nth(1).click()
        expect(b.locator('.refpanel')).to_contain_text('fictional mobile app')
        expect(button(b,'Approve introduction')).to_be_visible()
        assert not errors,errors
        print('PASS catalog search, range, source, mobile publishing, city handoff and scoped disclosure')
    finally:
        for page in created:
            api(page,'delete')


if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw.chromium.launch(channel='chrome'))
