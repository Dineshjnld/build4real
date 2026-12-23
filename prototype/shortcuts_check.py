"""Review global actions and passkey fallback without creating an account."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

OUT = Path(__file__).resolve().parents[1]/'research'/'design'
OUT.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(90000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    for width in (360,390,768,1024,1366,1440,1920):
        page.set_viewport_size(dict(width=width,height=900))
        page.goto('http://localhost:8746/passkey')
        expect(page.locator('p')).to_contain_text('Open Account')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=OUT/f'passkey-{width}.png')
    page.goto('http://127.0.0.1:8746/#workspace',wait_until='domcontentloaded')
    expect(page.locator('.desk-search')).to_be_visible(timeout=30000)
    def shortcuts():
        page.locator('#more-trigger').click()
        page.locator('#more-views [data-launch=work-menu]').click()
    for w in [1366,360]:
        page.set_viewport_size(dict(width=w,height=850))
        page.keyboard.press('Control+.')
        dialog=page.locator('#work-actions')
        expect(dialog).to_be_visible()
        assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        assert dialog.locator('a').first.evaluate('a=>a.offsetHeight<90 && a.offsetWidth>200')
        page.screenshot(path=OUT/f'commands-{w}.png')
        dialog.locator('#appearance').click()
        expect(page.locator('body')).to_have_attribute('data-theme','dark' if w==1366 else 'light')
        shortcuts()
        page.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        expect(page.locator('#more-trigger')).to_be_focused()
    shortcuts()
    page.locator('#route-jumps a[href="#builders"]').click()
    expect(page.locator('body')).to_have_attribute('data-screen','builders')
    shortcuts()
    page.locator('#work-actions a[href="/assets/start.html"]').click()
    expect(page.locator('h1')).to_be_visible()
    page.locator('header .brand').click()
    expect(page.locator('#home-title')).to_be_visible()
    assert not errors,errors
    browser.close()
    print('PASS shortcuts, theme, focus, guide, passkey fallback')
