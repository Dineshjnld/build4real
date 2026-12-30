"""Exercise Hyderabad controls in the public export at phone and desktop sizes."""
from playwright.sync_api import expect, sync_playwright
import check_wwaw


def check_bounds(page):
    boxes = []
    for selector in ("#city-tour", "#hyd-dock", "#map-controls"):
        box = page.locator(selector).bounding_box()
        assert box, selector
        x, y = box["x"], box["y"]
        right, bottom = x + box["width"], y + box["height"]
        assert 0 <= x < right <= page.viewport_size["width"], (selector, box)
        assert 0 <= y < bottom <= page.viewport_size["height"], (selector, box)
        for name, left, top, end, base in boxes:
            assert right <= left or end <= x or bottom <= top or base <= y, (selector, name, box)
        boxes.append((selector, x, y, right, bottom))


with check_wwaw.preview() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(reduced_motion="reduce")
    page.goto(url + "#world", wait_until="domcontentloaded")
    page.locator("#hyd-dock").wait_for()
    for width, height in [(320, 568), (390, 844), (844, 390), (1280, 720)]:
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("document.fonts.ready")
        page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        check_bounds(page)
        summary = page.locator("#hyd-dock summary")
        summary.click()
        expect(page.locator("#hyd-dock details")).to_have_attribute("open", "")
        check_bounds(page)
        summary.click()
        for label in ("Inbox", "Referrals", "My Agent"):
            page.get_by_role("navigation", name="Map shortcuts").get_by_role(
                "link", name=label, exact=True
            ).click(trial=True, timeout=5000)
        print("Map controls and office sheet passed", width, height, flush=True)
    browser.close()
