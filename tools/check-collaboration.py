"""Test the public collaboration paths on a local static build or an explicit preview."""
from functools import partial
from pathlib import Path
from threading import Thread
import runpy
import sys
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "prototype"))
from layout_matrix_check import CHECK

OUT = ROOT / "output/playwright"
OUT.mkdir(parents=True, exist_ok=True)


def verify(base):
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport=dict(width=1440, height=940), reduced_motion="reduce")
        page.set_default_timeout(30000)
        page.set_default_navigation_timeout(90000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        q = page.locator

        def audit(title, widths=(1440, 1024, 991, 768, 390, 320)):
            for width in widths:
                page.set_viewport_size(dict(width=width, height=940 if width > 700 else 850))
                page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
                result = page.evaluate(CHECK)
                if title in ("messages", "profile", "agents", "projects", "builders", "opening"):
                    heading = q("#page-name").bounding_box()
                    if not heading or heading["height"] < 15:
                        errors.append([width, title, "missing page title"])
                if any(result.values()):
                    errors.append([width, title, result])
                if width in (1440, 390):
                    page.screenshot(path=OUT / f"{prefix}-{title}-{width}.png", animations="disabled")
            page.set_viewport_size(dict(width=1440, height=940))
            print(title, errors[-2:], flush=True)

        page.goto(base + "/#home", wait_until="domcontentloaded")
        q("#explore-grid .listing-title").first.wait_for(timeout=60000)
        page.evaluate("document.fonts.ready")
        page.evaluate("document.querySelector('.match-visual img').decode()")
        public = page.locator("html[data-public-demo]").count()
        prefix = "collab" if public else "local"
        audit("home")
        q("#run-match").click()
        q("#match-check button").click()
        q(".match-pipeline").wait_for()
        if public:
            expect(q("#match-trace")).to_contain_text("Mira")
            assert q("#match-trace a.match-result").count() > 0
        page.screenshot(path=OUT / f"{prefix}-match.png")
        page.keyboard.press("Escape")
        expect(q("#run-match")).to_be_focused()
        q("#primary-links [href='#messages']").click()
        q(".inbox-page").wait_for()
        audit("messages")
        q(".inbox-empty [href='#projects/example-1']").click()
        expect(q(".example-discussion")).to_contain_text("Mira")
        expect(q(".opening-team")).to_contain_text("Python")
        expect(q("#reload")).to_be_hidden()
        assert not q(".opening-team").get_by_role("button", name="Apply to join").count()
        q(".sample-application summary").click()
        q(".sample-application textarea").fill("An example draft for review")
        audit("example")
        page.go_back()
        q(".inbox-page").wait_for()
        q(".inbox-menu [href='#messages/referrals']").click()
        q(".inbox-menu [href='#messages/referrals'][aria-current]").wait_for()
        q(".inbox-menu [href='#messages/agents']").click()
        expect(q(".message-log")).to_contain_text("skill match", timeout=20000)
        q(".inbox-section [href='#mission']").click()
        q(".mc-traffic").wait_for()
        q(".mc-traffic-main").get_by_role("button", name="Run demo exchange").click()
        expect(q(".mc-outcome")).to_contain_text("Draft ready for review", timeout=20000)
        audit("agents")
        q(".mc-conversation select").select_option("9")
        q(".mc-conversation").get_by_role("button", name="Run demo exchange").click()
        expect(q(".mc-outcome")).to_contain_text("Missing evidence", timeout=20000)
        q("#my-profile").click()
        q(".profile-page").wait_for()
        audit("profile")
        q(".profile-link[href='#builders']").click()
        q(".builder-finder").wait_for()
        audit("builders")
        q("#primary-links [href='#projects']").click()
        q("#content:not([aria-busy])").wait_for()
        audit("projects")
        if public:
            q(".project-card").first.get_by_text("Opening details", exact=True).first.click()
            q(".opening-page").wait_for()
            audit("opening")
            q(".opening-page").get_by_role("link", name="View Mira’s sample profile").click()
            expect(q(".builder-card").first).to_contain_text("Mira", timeout=15000)
        q("#primary-links [href='#home']").click()
        q("#run-match").wait_for()
        q("#more-trigger").click()
        q("#more-views [href='#discover']").wait_for()
        page.keyboard.press("Escape")
        q("#lab-theme").click()
        audit("dark", (1440,390))
        page.set_viewport_size(dict(width=390, height=850))
        q("#primary-links [href='#messages']").click()
        q(".inbox-page").wait_for()
        q("#more-trigger").click()
        q("#more-views [href='#builders']").click()
        q(".builder-finder").wait_for()
        if not public:
            # A failed workspace must leave sample matching and tab-local traces usable.
            page.route("**/api/workspace*", lambda route: route.abort())
            page.goto(base + "/#home/match", wait_until="domcontentloaded")
            q("#match-check button").click()
            q("#match-trace").get_by_role("button", name="Try sample board").click()
            expect(q("#match-trace")).to_contain_text("Fictional sample board")
            expect(q("#match-trace")).to_contain_text("Mira")
            q("#match-trace a.match-result").first.click()
            expect(q(".example-discussion")).to_contain_text("Mira")
            q("#primary-links [href='#messages']").click()
            expect(q(".inbox-pane")).to_contain_text("Conversations unavailable")
            q(".inbox-menu [href='#messages/agents']").click()
            expect(q(".message-log")).to_contain_text("Project board unavailable")
            q(".inbox-section [href='#mission']").click()
            q(".mc-traffic").wait_for()
            print("PASS blocked workspace recovery and tab-local traces", flush=True)
        browser.close()
        assert not errors, errors[:5]
        print("PASS navigation, match, messages, exchanges, profiles and team views", flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        verify(sys.argv[1].rstrip("/"))
    else:
        preview = runpy.run_path(str(ROOT / "tools/check-public.py"))
        handler = partial(preview["Handler"], directory=ROOT / "dist")
        with preview["PreviewServer"](("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                verify(f"http://127.0.0.1:{server.server_port}")
            finally:
                server.shutdown()
