"""Exercise the actual floor module with a deterministic clock in a local browser."""
from pathlib import Path
from statistics import median
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
CAPTURES = ROOT.parent / "research" / "agent-visits"
CAPTURES.mkdir(parents=True, exist_ok=True)


def fixture(route):
    name = route.request.url.split("/")[-1]
    if name == "floor":
        return route.fulfill(content_type="text/html", body="""
        <link rel="stylesheet" href="/agent-floor.css">
        <div id="room" style="height:95vh"></div>
        <script type="module">
        import {mountAgentFloor} from '/agent-floor.js'
        window.roomControl=mountAgentFloor(document.querySelector('#room'))
        </script>""")
    if not name.endswith((".js", ".css", ".webp")) or name not in {
        p.name for p in (ROOT / "assets").iterdir()
    }:
        return route.abort()
    path = ROOT / "assets" / name
    if name != "agent-floor.js":
        return route.fulfill(path=path)
    # Observe the rendered courier and control time without replacing draw().
    source = path.read_text(encoding="utf8")
    if "--benchmark" in sys.argv:
        source = source.replace("renderer.render(scene,camera)",
            "renderer.render(scene,camera); (window.samples??=[]).push([performance.now(),canvas.width])")
    else:
        source = source.replace("function tick(now){",
            """window.seek=t=>{elapsed=t;draw()}
            window.delivery=()=>links.filter(l=>l.message.visible).map(l=>({
              target:l.target,x:l.message.position.x,
              midpoint:(origin.x+destination.x)/2,
              trail:l.trail.filter(d=>d.visible).map(d=>d.position.x)
            }))
            function tick(now){return;""")
    route.fulfill(content_type="text/javascript", body=source)


def check_interruptions(page, webgl):
    for phase in ["failed", "declined", "cancelled", "completed"]:
        page.evaluate("roomControl.update({phase:'running',from:'scout',to:'owner'})")
        assert page.locator("[data-transfer] .af-ping").count() == 1
        if webgl:
            assert page.evaluate("delivery().length") == 1
        page.evaluate("phase=>roomControl.update({phase,from:'scout',to:'owner'})", phase)
        assert page.locator("[data-transfer],.af-ping").count() == 0
        assert page.locator('[data-flow="to"]').evaluate(
            "e=>getComputedStyle(e,'::before').animationName") == "none"
        if webgl:
            assert page.evaluate("delivery()") == []
    page.evaluate("roomControl.update({phase:'completed',from:'owner',to:'owner',delivered:true})")
    assert page.locator("[data-transfer],.af-ping").count() == 0


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
    if "--benchmark" not in sys.argv:
        page = browser.new_page(viewport=dict(width=390, height=340))
        page.route("**/*", fixture)
        page.route("**/three.module.min.js", lambda route: route.abort())
        page.goto("http://127.0.0.1/floor")
        page.wait_for_selector('[data-mode="still"]')
        check_interruptions(page, False)
        page.close()
    for width, height in [(390, 340), (920, 680)]:
        page = browser.new_page(viewport=dict(width=width, height=height))
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", fixture)
        page.goto("http://127.0.0.1/floor")
        page.wait_for_selector('.agent-floor[data-mode="3d"]', timeout=15000)
        if "--benchmark" in sys.argv:
            page.evaluate("roomControl.update({phase:'running',from:'owner',to:'scout'}); samples=[]")
            page.wait_for_function("samples.length>=18", timeout=60000)
            samples = page.evaluate("samples.slice(0,18)")
            intervals = [b[0]-a[0] for a,b in zip(samples, samples[1:])]
            print(width, "canvas", samples[0][1], "to", samples[-1][1],
                  "median ms first/last 6", *(round(median(x),1) for x in [intervals[:6], intervals[-6:]]), flush=True)
            page.evaluate("roomControl.pause(); samples=[]")
            page.wait_for_timeout(400)
            assert page.evaluate("samples.length") == 0
            assert not errors, errors
            page.close()
            continue
        for index, visitor in enumerate(["owner", "scout", "referrer", "reviewer"]):
            def sample(seconds):
                return page.evaluate("""t=>{
                  seek(t)
                  return [...document.querySelectorAll('.af-hit')].filter(hit=>
                    Math.abs(parseFloat(hit.style.translate))>8
                  ).map(hit=>hit.nextElementSibling.dataset.agentId)
                }""", index * 10 + seconds)

            assert sample(0) == []
            assert sample(3.6) == [visitor]
            page.screenshot(path=CAPTURES / f"{width}-{visitor}.png")
            sample(6.2)
            if index == 1:
                assert sample(7) == [visitor]
                page.evaluate("roomControl.pause(true)")
                assert sample(7) == []
                page.evaluate("roomControl.pause(false)")
                assert sample(7.1) == []
            assert sample(9.9) == []
        sample(10)
        sample(11)
        page.evaluate("roomControl.update({phase:'running',from:'owner',to:'scout'})")
        assert not page.locator(".af-demo").is_visible()
        assert page.locator('[data-flow="to"]').inner_text() == "Job scout"
        for i, peer in enumerate(["scout", "referrer", "reviewer"]):
            page.evaluate("peer=>roomControl.update({phase:'review',to:'owner',peer})", peer)
            assert peer in sample(15 + i * 4)
            assert page.locator(".af-ping").count() == 0
            assert not page.locator(".af-demo").is_visible()
            assert page.evaluate("delivery()") == []
            page.evaluate("""peer=>roomControl.update({
                phase:'completed',from:'owner',to:peer,delivered:true
            })""", peer)
            sample(15.32 + i * 4)
            delivery, = page.evaluate("delivery()")
            assert delivery["target"] == peer
            assert abs(delivery["x"] - delivery["midpoint"]) < .001
            assert len(delivery["trail"]) == 4
            assert delivery["x"] > max(delivery["trail"])
            if peer == "referrer":
                page.screenshot(path=CAPTURES / f"{width}-handoff.png")
        check_interruptions(page, True)
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_selector('[data-motion="off"]')
        assert sample(24) == []
        page.evaluate("roomControl.dispose()")
        assert page.locator(".agent-floor").count() == 0
        assert not errors, errors
        page.close()
        print(width, "passed all visits, pause, interruption, reduced motion and disposal")
    browser.close()
