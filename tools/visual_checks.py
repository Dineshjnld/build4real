"""Cross-browser Discover regression checks for check-public.py --visuals."""
import json
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "prototype"))
from layout_matrix_check import CHECK, SIZES

OUT = ROOT / "output" / "playwright"
ENGINES = ("chromium", "firefox", "webkit")
ROUTES = {
    "opportunities": "#event-dates",
    "projects": ".project-card",
    "builders": ".builder-finder",
    "startups": "#hiring-search",
}


def audit_page(page, base, engine, errors):
    def capture(name):
        page.screenshot(path=OUT / f"{engine}-{name}.png", animations="disabled")

    def inspect(view, width, height):
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        report = page.evaluate(CHECK)
        if report["bad"] or report["small"]:
            errors.append(dict(view=view, width=width, height=height, **report))

    def results():
        page.wait_for_selector("#explore-grid:not([aria-busy]) article")

    q = page.locator
    page.set_default_timeout(45000)
    page.set_default_navigation_timeout(60000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/", wait_until="domcontentloaded")
    results()
    page.evaluate("document.fonts.ready")
    page.evaluate("Promise.all([...document.querySelectorAll('#hub-strip img')].slice(0,5).map(i=>i.decode()))")
    capture("home")
    for mode in ("grid", "list"):
        q(f".listing-layout [data-layout={mode}]").click()
        page.evaluate("scrollTo(0,0)")
        for width, height in SIZES:
            inspect(mode, width, height)
            if mode == "grid" and width == 390:
                capture("phone")
            if mode == "list" and width in (390, 600, 1440):
                q("#explore-results").evaluate("e=>e.scrollIntoView({block:'start'})")
                capture(f"list-{width}")
                page.evaluate("scrollTo(0,0)")

    page.set_viewport_size(dict(width=1440, height=920))
    q("#lab-theme").click()
    q(".earth-marker[data-place=Hyderabad]").click()
    results()
    expect(q("#result-heading")).to_contain_text("Hyderabad")
    capture("search-dark")
    q(".listing-title").first.click()
    expect(q("#listing-drawer")).to_be_visible()
    page.keyboard.press("Escape")
    q("#explore-reset").click()
    q("#explore-query").fill("zzzznosuchresultbla")
    q("#explore-query").press("Enter")
    expect(q(".no-opportunities")).to_be_visible(timeout=30000)
    q(".no-opportunities").get_by_text("Start over").click()
    results()
    q("#lab-theme").click()
    sizes = [(1440, 920), (600, 810), (390, 844), (320, 568)]
    for route, selector in ROUTES.items():
        page.goto(base + "/#" + route)
        page.wait_for_selector(selector)
        for width, height in sizes:
            inspect(route, width, height)
            if width == 1440:
                capture(route)

    # Fail only the directory feed. A new document starts a fresh search worker.
    page.set_viewport_size(dict(width=390, height=844))
    feed = "**/assets/startup-index.json"
    page.route(feed, lambda route: route.abort())
    page.goto(base + "/?fail=1#home", wait_until="domcontentloaded")
    expect(q(".no-opportunities")).to_contain_text("Try again", timeout=30000)
    page.unroute(feed)
    q(".no-opportunities button").first.click()
    results()
    expect(q("#all-hubs")).to_be_enabled()
    count = 2 * len(SIZES) + len(ROUTES) * len(sizes)
    print(f"{engine} inspected {count} layouts and verified search and retry", flush=True)


def check_visuals(base, engines):
    OUT.mkdir(parents=True, exist_ok=True)
    failed = []
    with sync_playwright() as pw:
        for engine in engines or ENGINES:
            if engine not in ENGINES:
                raise SystemExit("Expected chromium, firefox or webkit")
            errors = []
            browser = getattr(pw, engine).launch()
            try:
                page = browser.new_page(viewport=dict(width=1440, height=920), reduced_motion="reduce")
                audit_page(page, base, engine, errors)
            except Exception as error:
                errors.append(str(error))
            finally:
                (OUT / f"{engine}-audit.json").write_text(json.dumps(errors, indent=2), encoding="utf8")
                browser.close()
            if errors:
                failed.append(engine)
                print(engine, errors[0], flush=True)
    if failed:
        raise SystemExit(f"Visual checks failed in {', '.join(failed)}. See {OUT}")
