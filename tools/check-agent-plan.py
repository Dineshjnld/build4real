"""Exercise the Neuro-SAN graph using only public reads. Optionally check an HTTPS site root."""
from contextlib import nullcontext
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from check_wwaw import ROOT, preview

sys.path.insert(0, str(ROOT / "prototype"))
from layout_matrix_check import CHECK


def exercise(browser, base):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="block")
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def allow_site_reads(route):
        if route.request.method != "GET":
            errors.append(route.request.method + " during local planning")
        if route.request.url.startswith(base) and route.request.method == "GET":
            route.continue_()
        else:
            route.abort()

    page.route("**/*", allow_site_reads)
    page.goto(base + "#agent/plan", wait_until="domcontentloaded", timeout=120000)
    q = page.locator
    page.wait_for_function("!!window.__nsweb?.engine?.top?.network")
    page.evaluate("document.fonts.ready")
    run = q(".own-plan-form button[type=submit]")
    form = q(".own-plan-form select")
    form.last.select_option("30")
    run.click()
    expect(q(".own-plan")).to_have_attribute("data-outcome", "no-match")
    expect(q(".own-plan-log .own-turn")).to_have_count(1)
    form.last.select_option("90")
    run.click()
    expect(q(".own-plan")).to_have_attribute("data-outcome", "ready")
    expect(q(".own-plan-log .own-turn")).to_have_count(3)
    expect(q(".own-plan-log")).to_contain_text("testing")
    expect(q(".own-plan-log")).to_contain_text("Mira")
    assert q(".own-plan .own-links a").get_attribute("href") == "#projects/example-1"
    for width in (1440, 1024, 880, 768, 390, 320):
        page.set_viewport_size(dict(width=width, height=900))
        page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
        audit = page.evaluate(CHECK)
        assert not any(audit.values()), (width, audit)
    page.set_viewport_size(dict(width=1440, height=900))
    q(".own-plan-head a").click()
    expect(q(".mc-map-title")).to_contain_text("9 / 9", timeout=45000)
    expect(q(".mc-network path.practice")).to_have_count(12, timeout=15000)
    expect(q('.mc-network [data-node="navigator"]')).to_contain_text("Practice")
    expect(q('.mc-network [data-node="directory_scout"]')).to_contain_text("Idle")
    assert not errors, errors
    dest = ROOT / "output" / "submission"
    dest.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=dest/"10-network.jpg", quality=95)
    page.close()
    print("PASS", base, "no match, 90-minute plan, practice calls, six responsive layouts, no model or write requests")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        url = urlsplit(sys.argv[1])
        if url.scheme != "https" or not url.hostname or url.username or url.path not in ("", "/") or url.query or url.fragment:
            raise SystemExit("Expected HTTPS site root")
        site = nullcontext(sys.argv[1].rstrip("/") + "/")
    else:
        site = preview()
    with site as base, sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--disable-webgl"])
        exercise(browser, base)
        browser.close()
