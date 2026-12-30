"""Walk the public product through its visible controls after building dist."""
import check_wwaw
from playwright.sync_api import expect, sync_playwright


def visit(page, selector, route):
    link = page.locator(f'{selector}[href="#{route}"]')
    link.click(timeout=6000)
    expect(page).to_have_url(base + '#' + route)
    expect(page.locator('body')).to_have_attribute('data-screen', route.split('/')[0])
    page.evaluate('document.fonts.ready')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), route


with check_wwaw.preview() as base, sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    for width, height in [(320, 568), (390, 844), (844, 390), (1440, 900)]:
        page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(base + '#messages', wait_until='domcontentloaded')
        for tab in ['agents', 'referrals', 'team']:
            visit(page, '.inbox-menu a', 'messages/' + tab)
            expect(page.locator('.inbox-menu [aria-current]')).to_have_attribute('href', '#messages/' + tab)
        visit(page, '#primary-links a', 'referrals')
        visit(page, '#primary-links a', 'agent')
        for tab in ['plan', 'exchanges', 'log', 'connections']:
            visit(page, '.own-tab', 'agent/' + tab)
        expect(page.locator('.own-connections')).to_contain_text('Public demo')
        visit(page, '#primary-links a', 'messages')
        expect(page.locator('.inbox-overview')).to_be_visible()
        account = page.get_by_role('link', name='Open account inbox')
        expect(account).to_have_attribute('href', 'https://build4real-app.onrender.com/#messages')
        account.click(trial=True, timeout=5000)
        page.goto(base + '#profile', wait_until='domcontentloaded')
        profile = page.get_by_role('link', name='Open account site', exact=True)
        expect(profile).to_have_attribute('href', 'https://build4real-app.onrender.com/#profile')
        profile.click(trial=True, timeout=5000)
        assert not errors, errors
        page.close()
        print('Inbox, referrals and personal agent passed', width, flush=True)
    browser.close()
