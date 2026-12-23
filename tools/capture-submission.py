"""Record a silent browser walkthrough of the public export. No external messages or model calls."""
import json
from pathlib import Path
import sys
from time import monotonic
from playwright.sync_api import sync_playwright, expect
from check_wwaw import preview

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "submission"
OUTPUT.mkdir(parents=True, exist_ok=True)
SIZE = dict(width=1440, height=900)


def visit(browser, url, film):
    options = {"record_video_dir": OUTPUT, "record_video_size": SIZE} if film else {}
    context = browser.new_context(viewport=SIZE, locale="en-US", service_workers="block", **options)
    page = context.new_page()
    errors, markers = [], {}
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(60000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) and r.request.method == "GET" else r.abort())
    q = page.locator
    def wait(seconds):
        page.wait_for_timeout(int(1000 * (seconds if film else min(seconds, .3))))
    def mark(label, shot=True):
        markers[label] = round(monotonic()-start, 2)
        print(label, markers[label], flush=True)
        if shot:
            page.screenshot(path=OUTPUT / (label+".jpg"), quality=95)
    def click(selector):
        target = q(selector)
        target.hover()
        wait(.55)
        target.click()
        page.mouse.move(1399, 453)
    def stage():
        q(".own-stage .af-label").first.wait_for()
        page.wait_for_function("!!document.querySelector('.agent-floor[data-mode]')")
        assert q(".agent-floor").get_attribute("data-mode") == "3d", "Recording requires WebGL"
        wait(1.2)
    start = monotonic()
    page.goto(url+"#agent", wait_until="domcontentloaded", timeout=100000)
    page.evaluate("document.fonts.ready")
    stage()
    mark("01-room")
    wait(4.5)
    click('.own-tab[href="#agent/plan"]')
    stage()
    q(".own-plan-form select").last.select_option("30")
    wait(1.5)
    mark("02-check", False)
    click('.own-plan-form [type=submit]')
    q('.own-plan[data-outcome="no-match"]').wait_for()
    wait(2.7)
    q(".own-plan-form select").last.select_option("90")
    wait(1)
    click('.own-plan-form [type=submit]')
    q('.own-plan[data-outcome="ready"]').wait_for()
    expect(q(".own-plan-log .own-turn")).to_have_count(3)
    wait(1)
    mark("03-plan")
    wait(5)
    click('.own-tab[href="#agent"]')
    stage()
    mark("04-intro", False)
    click('[data-run="referral"]')
    q('.own-run[data-phase="review"]').wait_for()
    wait(1.3)
    mark("05-review")
    wait(4.5)
    click(".own-draft .own-action")
    q('.own-run[data-phase="completed"]').wait_for()
    wait(3)
    page.get_by_role("button",name="Back to tasks",exact=True).click()
    wait(1.1)
    mark("06-team", False)
    click('[data-run="project"]')
    q('.own-run[data-phase="review"]').wait_for()
    wait(4.2)
    click(".own-draft .own-action")
    q('.own-run[data-phase="completed"]').wait_for()
    wait(1.4)
    mark("07-handoff")
    wait(3.5)
    click('.own-tab[href="#agent/log"]')
    stage()
    expect(q(".own-events")).to_contain_text("Checked the sample brief")
    mark("08-activity")
    wait(4.5)
    click('#primary-links a[href="#mission"]')
    expect(q(".mc-map-title")).to_contain_text("9 / 9", timeout=50000)
    wait(1)
    mark("09-network")
    wait(5.5)
    mark("end", False)
    (OUTPUT/"times.json").write_text(json.dumps(markers, indent=2))
    raw = Path(page.video.path()) if film else None
    context.close()
    if raw:
        (OUTPUT/"source.txt").write_text(raw.name)
        print(raw)
    assert not errors, errors

if __name__ == "__main__":
    with preview() as base, sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        visit(browser, base, "--film" in sys.argv)
        browser.close()
