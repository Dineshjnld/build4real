"""Exercise public submission entry points against the local export."""
from check_wwaw import preview
from playwright.sync_api import sync_playwright, expect

with preview() as url, sync_playwright() as pw:
    browser = pw.chromium.launch()
    errors = []
    for width, height in [(320,568),(390,844),(844,390),(1440,900)]:
        page = browser.new_page(viewport=dict(width=width,height=height))
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        page.set_default_timeout(12000)
        page.goto(url, wait_until="domcontentloaded")
        page.get_by_text("jobs in snapshot", exact=False).first.wait_for()
        page.locator("#more-trigger").click()
        page.locator('#more-views a[href="/assets/start.html"]').click()
        expect(page.locator("#guide nav a")).to_have_count(6)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        for link in page.locator('.notes a[href^="/"]:not([href^="/#"])').all():
            response = page.request.get(link.get_attribute("href").replace("/", url, 1))
            assert response.ok and "text/html" not in response.headers["content-type"]
        page.locator('#guide a[href="/#agent"]').click()
        expect(page.locator(".own-hello")).to_contain_text("Public demo")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator('.own-starter[data-run="referral"]').click()
        assert not errors, errors
        page.close()
        print("PASS", width, height, flush=True)
    browser.close()
