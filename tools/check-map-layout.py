"""Exercise Hyderabad map controls locally or on a deployed host."""
import argparse
from contextlib import nullcontext
import re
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


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--base", help="Deployed HTTPS origin. Defaults to the local static export.")
args = parser.parse_args()
target = nullcontext(args.base.rstrip("/") + "/") if args.base else check_wwaw.preview()

with target as url, sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    early = browser.new_page(viewport={"width": 390, "height": 844})
    delayed_countries = []
    early.route("**/assets/countries.json", lambda route: delayed_countries.append(route))
    early.goto(url + "#discover", wait_until="domcontentloaded")
    search = early.locator("#city-query")
    if not search.is_visible():
        early.locator("#scout-location").click()
    search.fill("Hyderabad")
    search.press("Enter")
    assert len(delayed_countries) == 1
    delayed_countries.pop().continue_()
    expect(early.locator("#country")).to_have_value("IN")
    expect(search).to_have_value("Hyderabad")
    early.locator("#scout-matches").click()
    curated = early.locator("#pin-breakdown button").filter(has_text="curated office")
    expect(curated).to_have_text("10 curated office pins", timeout=25000)
    curated.click()
    expect(early.locator("#company-group-note")).to_contain_text("1 building pin · 7 campus pins · 2 tower pins")
    early.locator("#company-group-query").fill("Adibatla")
    expect(early.locator("#company-group-rows")).to_contain_text("Tata Consultancy Services")
    early.locator("#company-group-query").fill("Pocharam")
    expect(early.locator("#company-group-count")).to_have_text("1 of 10 companies")
    early.locator("#company-group-rows").get_by_role("button", name=re.compile("Infosys.*Campus pin")).click()
    profile = early.locator("#company-profile")
    expect(profile).to_contain_text("Pocharam Development Center · Campus pin")
    expect(profile.get_by_role("link", name="View on opportunity map")).to_have_attribute(
        "href", "#world?office=Infosys"
    )
    print("Hyderabad search survived delayed country initialization", flush=True)
    early.close()
    page = browser.new_page(reduced_motion="reduce")
    page.goto(url + "#world", wait_until="domcontentloaded")
    page.locator("#hyd-dock").wait_for()
    for width, height in [(320, 568), (390, 844), (844, 390), (1280, 720)]:
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("document.fonts.ready")
        page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        check_bounds(page)
        toggle = page.locator("#hyd-dock .hyd-expand")
        if width <= 680:
            expect(toggle).to_have_attribute("aria-expanded", "false")
            expect(page.locator("#hyd-office-details")).to_be_hidden()
            compact_height = page.locator("#hyd-dock").bounding_box()["height"]
            toggle.click()
            expect(toggle).to_have_attribute("aria-expanded", "true")
            assert page.locator("#hyd-dock").bounding_box()["height"] > compact_height
        expect(page.locator("#hyd-dock .hyd-precision")).to_have_text("Building pin")
        expect(page.locator("#hyd-dock .hyd-directory")).to_have_attribute("href", "#discover")
        summary = page.locator("#hyd-dock summary")
        summary.click()
        expect(page.locator("#hyd-dock details")).to_have_attribute("open", "")
        check_bounds(page)
        summary.click()
        if width <= 680:
            toggle.click()
            expect(page.locator("#hyd-office-details")).to_be_hidden()
        for label in ("Inbox", "Referrals", "My Agent"):
            page.get_by_role("navigation", name="Map shortcuts").get_by_role(
                "link", name=label, exact=True
            ).click(trial=True, timeout=5000)
        print("Map controls and office sheet passed", width, height, flush=True)
    page.locator("#hyd-dock .hyd-directory").click()
    expect(page.locator("body")).to_have_attribute("data-screen", "discover")
    page.goto(url + "#world?office=Redwood+Software", wait_until="domcontentloaded")
    expect(page.locator(".hyd-pin")).to_have_text("Redwood Software")
    expect(page.locator("#hyd-dock .hyd-precision")).to_have_text("Tower pin")
    page.locator("#hyd-dock nav").get_by_role("button", name="Google", exact=True).click()
    expect(page.locator(".hyd-pin")).to_have_text("Google")
    expect(page.locator("#hyd-dock .hyd-precision")).to_contain_text("Campus pin")
    page.locator("#hyd-dock nav").get_by_role("button", name="Infosys", exact=True).click()
    expect(page.locator(".hyd-pin")).to_have_text("Infosys")
    expect(page.locator("#hyd-dock strong")).to_have_text("Pocharam Development Center")
    expect(page.locator("#hyd-dock .hyd-address")).to_contain_text("Medchal–Malkajgiri")
    expect(page.locator("#city-tour output")).to_have_text(
        re.compile(r"Street approach · \d+ m from property pin"), timeout=45000
    )
    page.evaluate("""window.dispatchEvent(new CustomEvent('cityvisit',{detail:{
        id:'test-role',kind:'job',label:'Infosys · Software Engineer',city:'Hyderabad'
    }}))""")
    expect(page.locator(".city-destination")).to_contain_text("Worksite unconfirmed")
    zoom_out = page.locator("#atlas").get_by_role("button", name="Zoom out", exact=True)
    for _ in range(5):
        zoom_out.click()
        page.wait_for_timeout(350)
    expect(page.locator("#city-tour output")).to_have_text(
        "Zoom in to find a street approach.", timeout=10000
    )
    page.reload(wait_until="domcontentloaded")
    expect(page.locator(".hyd-pin")).to_have_text("Redwood Software", timeout=20000)
    page.goto(url + "#world?office=Tata+Consultancy+Services", wait_until="domcontentloaded")
    expect(page.locator(".hyd-pin")).to_have_text("Tata Consultancy Services", timeout=20000)
    expect(page.locator("#city-tour output")).to_have_text(
        re.compile(r"Street approach · \d+ m from property pin"), timeout=45000
    )
    page.set_viewport_size({"width": 390, "height": 844})
    page.reload(wait_until="domcontentloaded")
    expect(page.locator(".hyd-pin")).to_have_text("Tata Consultancy Services", timeout=20000)
    expect(page.locator("#city-tour output")).to_have_text(
        re.compile(r"Street approach · \d+ m from property pin"), timeout=45000
    )
    browser.close()
    browser = pw.chromium.launch(args=["--disable-webgl", "--disable-webgl2"])
    for width, height in [(320, 568), (390, 844), (844, 390), (1440, 900)]:
        page = browser.new_page(viewport={"width": width, "height": height})
        page.goto(url + "#world", wait_until="domcontentloaded")
        panel = page.locator("#map-fallback")
        expect(panel).to_be_visible()
        expect(page.locator("#city-tour")).to_be_hidden()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        directory = panel.get_by_role("link", name="City directory")
        directory.focus()
        page.keyboard.press("Tab")
        expect(panel.get_by_role("link", name="Jobs and events")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("body")).to_have_attribute("data-screen", "opportunities")
        page.go_back()
        expect(panel).to_be_visible()
        expect(page.locator("#city-tour")).to_be_hidden()
        page.goto(url + "#world?office=Infosys")
        offices = panel.get_by_label("Hyderabad office locations")
        expect(offices).to_have_value("Infosys")
        expect(panel.locator(".fallback-office-evidence")).to_contain_text("Pocharam Development Center")
        expect(panel.get_by_role("link", name="Employer address")).to_have_attribute(
            "href", re.compile(r"^https://www\.infosys\.com/")
        )
        assert panel.evaluate("""panel => {
            const note = panel.querySelector('.fallback-office-evidence small');
            return note.getBoundingClientRect().bottom <= panel.parentElement.getBoundingClientRect().bottom;
        }"""), "The map container clips the fallback office evidence."
        offices.focus()
        offices.press("ArrowUp")
        expect(offices).to_have_value("Google")
        expect(panel.locator(".fallback-office-evidence")).to_contain_text("DivyaSree Omega")
        print("WebGL fallback keyboard navigation passed", width, height, flush=True)
        page.close()
    browser.close()
