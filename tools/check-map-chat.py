"""Verify the real launcher can be clicked after the map covers the header."""
from playwright.sync_api import sync_playwright, expect
import check_wwaw


with check_wwaw.preview() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    for width, height in [(1280, 720), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height})
        page.set_default_timeout(45000)
        page.goto(url + "#world", wait_until="domcontentloaded")
        launcher = page.locator("#city-tour #ask")
        launcher.click()
        expect(page.locator("#ns-input")).to_be_visible(timeout=30000)
        page.keyboard.press("Escape")
        expect(page.locator("#bot")).not_to_be_visible()
        page.get_by_role("navigation", name="Map shortcuts").get_by_role("link", name="Inbox").click()
        expect(page.locator(".inbox-overview h2")).to_have_text("Inbox")
        expect(page.locator("header #ask")).to_have_count(1)
        expect(page.locator("#ask")).to_have_count(1)
        page.close()
        print("Map chat and header restoration passed", width, flush=True)
    browser.close()
