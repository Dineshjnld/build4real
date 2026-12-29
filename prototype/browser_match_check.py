from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8746/#world',wait_until='domcontentloaded')
    panel=page.locator('#browser-advisor')
    panel.locator('summary').click(timeout=15000)
    requests=[]
    page.on('request',lambda r:requests.append(r.url+' '+(r.post_data or '')) if r.method=='POST' else None)
    panel.locator('[name=skill]').fill('Flutter')
    panel.locator('form>button').click()
    expect(panel.locator('article').first).to_be_visible(timeout=10000)
    print(ascii(panel.locator('article').first.inner_text()))
    assert not any('flutter' in r.lower() for r in requests)
    assert not errors,errors
    browser.close()
