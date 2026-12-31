"""Check projected map labels during camera changes locally or on a deployed host."""
import argparse
from contextlib import nullcontext

from playwright.sync_api import expect, sync_playwright
import check_wwaw


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--base", help="Deployed HTTPS origin. Defaults to the local static export.")
args = parser.parse_args()
target = nullcontext(args.base.rstrip("/") + "/") if args.base else check_wwaw.preview()

with target as base, sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    for width, height in ((390, 844), (1440, 900)):
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.goto(base + "#world?office=Redwood+Software", wait_until="domcontentloaded")
        expect(page.locator(".hyd-pin")).to_have_text("Redwood Software", timeout=45000)
        expect(page.locator(".city-actors.models-ready")).to_be_visible(timeout=45000)
        pointer = (width // 2, height // 2)
        check = """() => {
            const labels = [...document.querySelectorAll('.hyd-pin,.city-bot span')]
                .map(el => el.getBoundingClientRect()).filter(rect => rect.width && rect.height);
            return labels.length === 4 && labels.every((a, i) =>
                labels.slice(0,i).every(b =>
                    a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
        }"""
        for movement in ("initial", "rotate", "pan", "zoom"):
            position = "() => Array.from(document.querySelectorAll('.city-bot'), el => el.style.transform).join('|')"
            before = page.evaluate(position)
            if movement in ("rotate", "pan"):
                key = "right" if movement == "rotate" else "left"
                page.mouse.move(*pointer)
                page.mouse.down(button=key)
                page.mouse.move(pointer[0]+45, pointer[1]-16, steps=8)
                page.mouse.up(button=key)
            elif movement == "zoom":
                page.get_by_role("button", name="Zoom in", exact=True).click()
            if movement != "initial":
                page.wait_for_function(
                    "before => Array.from(document.querySelectorAll('.city-bot'), el => el.style.transform).join('|') !== before",
                    arg=before, timeout=10000
                )
            page.wait_for_function(check, timeout=10000)
            print("No label intersections", width, movement, flush=True)
        page.emulate_media(reduced_motion="no-preference")
        for office in ("Zenoti", "Microsoft", "Amazon", "Infosys"):
            page.locator("#hyd-dock nav").get_by_role("button", name=office, exact=True).click()
            expect(page.locator(".hyd-pin")).to_have_text(office)
            expect(page.locator(".city-actors.models-ready")).to_be_visible(timeout=45000)
            result = page.evaluate("""async () => {
                const samples = new Set();
                let overlaps = 0;
                for (let i = 0; i < 12; i++) {
                    await new Promise(resolve => setTimeout(resolve, 125));
                    const bodies = [...document.querySelectorAll('.city-bot')];
                    samples.add(bodies.map(el => el.style.transform).join('|'));
                    const rects = [...document.querySelectorAll('.hyd-pin,.city-bot span')]
                        .map(el => el.getBoundingClientRect());
                    overlaps += Number(rects.some((a,i) => rects.slice(0,i).some(b =>
                        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)));
                }
                return {positions:samples.size,overlaps};
            }""")
            assert result["positions"] > 1 and result["overlaps"] == 0, (width, office, result)
            print("Moving labels clear", width, office, result, flush=True)
        page.close()
    browser.close()
