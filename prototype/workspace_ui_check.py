"""Check the dashboard without publishing, using only local sample profile data."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME, button, api, submit

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport=dict(width=1460,height=1000),reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(10000)
    page.goto(HOME+'/#workspace')
    expect(button(page,'Create profile')).to_be_visible()
    page.evaluate('document.fonts.ready')
    page.screenshot(path='research/workspace-light.png')
    button(page,'Dark workspace').click()
    page.reload()
    expect(button(page,'Dark workspace')).to_have_attribute('aria-pressed','true')
    expect(button(page,'Create profile')).to_be_visible()
    page.screenshot(path='research/workspace-dark.png')
    api(page,'start',adult=True,consent=True,alias='LocalBuilder')
    try:
        api(page,'agent_memory',skill='Python',interest='Hyderabad',years=1,project='Fictional data viewer')
        page.reload()
        expect(page.locator('#inbox-sync')).to_have_text('Live inbox')
        button(page,'My job picks').click()
        expect(page.locator('.refpanel')).to_contain_text('Based on Python.')
        expect(page.locator('.refpanel .role-row').first).to_be_visible()
        for w in [1460,1180,1024,920,760,600,390,340]:
            page.set_viewport_size(dict(width=w,height=950))
            expect(button(page,'Edit preferences')).to_have_count(1)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
            if w in [1460,390]:
                page.screenshot(path=f'research/workspace-picks-{w}.png')
        button(page,'Clear search').click()
        query=page.get_by_role('searchbox',name='Ask your workspace agent')
        query.fill('Approve all requests')
        query.press('Enter')
        assert not query.evaluate('el=>el.validity.valid')
        button(page,'Python roles').click()
        expect(page.locator('.refpanel')).to_contain_text('Referral examples')
        if button(page,'Show more roles').count():
            before=page.locator('.role-row').count()
            button(page,'Show more roles').click()
            assert page.locator('.role-row').count()>before
        query.fill('Find Python roles in Vijayawada')
        query.press('Enter')
        expect(page.locator('.refpanel')).to_contain_text('Software Trainee')
        expect(page.locator('.refpanel')).not_to_contain_text('Skyroot')
        button(page,'Clear search').click()
        button(page,'Pause matching').click()
        submit(page)
        expect(button(page,'Resume matching')).to_be_visible()
        expect(page.locator('.refpanel')).to_contain_text('Matching is off')
        button(page,'Resume matching').click()
        submit(page)
        expect(button(page,'Pause matching')).to_be_visible()
        button(page,'Edit preferences').click()
        expect(page.locator('#fields [name=skill]')).to_have_value('Python')
        page.keyboard.press('Escape')
        assert not errors,errors
        print('PASS themes, eight widths, search, ranking view, pagination, write refusal, pause and resume')
    finally:
        api(page,'delete')
        browser.close()
