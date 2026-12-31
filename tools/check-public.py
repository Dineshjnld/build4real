"""Check the exported static site locally or pass its HTTPS URL as the first argument."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import sys
import json

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[1]
VERCEL_CONFIG = json.loads((REPO / "vercel.json").read_text("utf-8"))
PUBLIC_CSP = next(
    header["value"]
    for rule in VERCEL_CONFIG["headers"]
    for header in rule["headers"]
    if header["key"].lower() == "content-security-policy"
)


class PreviewServer(ThreadingHTTPServer):
    # A cold start requests the page, fonts, module graph and catalog in parallel.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Content-Security-Policy", PUBLIC_CSP)
        super().end_headers()

    def handle(self):
        try:
            super().handle()
        except (ConnectionAbortedError, ConnectionResetError):
            # Browser shutdown closes idle HTTP/1.1 connections.
            self.close_connection = True

    def copyfile(self, source, outputfile):
        # A simulated visitor may close a provider tab during a background load.
        try:
            super().copyfile(source,outputfile)
        except (BrokenPipeError,ConnectionAbortedError,ConnectionResetError):
            self.close_connection=True


def check_layout_switch(page):
    grid = page.locator("#explore-grid")
    compact = page.get_by_role("button", name="List view", exact=True)
    cards = page.get_by_role("button", name="Grid view", exact=True)
    titles = grid.locator(".listing-title")
    labels = titles.all_text_contents()
    compact.press("Enter")
    assert compact.get_attribute("aria-pressed") == "true"
    assert grid.get_attribute("data-layout") == "list"
    assert labels == titles.all_text_contents()
    titles.first.press("Enter")
    page.wait_for_selector("#listing-drawer[open]")
    page.keyboard.press("Escape")
    assert titles.first.evaluate("b=>b===document.activeElement")
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("#explore-grid .listing-title", timeout=30000)
    assert grid.get_attribute("data-layout") == "list"
    for width in (320, 390, 768, 1024, 1440):
        page.set_viewport_size({"width":width, "height":850})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), width
        assert grid.locator(".listing-card").evaluate_all(
            "rows=>rows.every(r=>r.scrollWidth<=r.clientWidth+1)"), width
        assert titles.evaluate_all(
            "buttons=>buttons.every(b=>b.offsetHeight>=24&&b.offsetWidth>=24)"), width
    cards.click()
    assert cards.get_attribute("aria-pressed") == "true"
    assert compact.get_attribute("aria-pressed") == "false"
    assert grid.get_attribute("data-layout") == "grid"
    print("Grid/list, keyboard details, saved layout and five widths passed", flush=True)


def check_providers(page):
    # Intercept requests before entering fictional credentials. Nothing goes to a provider.
    providers = [
        ("OpenAI", "sk-proj-", "api.openai.com"),
        ("Google AI Studio", "AQ.", "generativelanguage.googleapis.com"),
        ("Otari", "otk_", "api.otari.ai"),
        ("Otari EU", "otk_v1_eu_", "eu.api.otari.ai"),
        ("OpenRouter", "sk-or-", "openrouter.ai"),
        ("Groq", "gsk_", "api.groq.com"),
        ("Anthropic", "sk-ant-", "api.anthropic.com"),
    ]
    origin = urlparse(page.url).netloc
    for provider, prefix, host in providers:
        trial = page.context.browser.new_page(viewport={"width": 390, "height": 844},
                                              service_workers="block")
        calls, wrong = [], []
        fake = prefix + "fictional-test-only"

        def intercept(route):
            request = route.request
            url = urlparse(request.url)
            if url.netloc == origin and "authorization" not in request.headers:
                return route.continue_()
            if url.hostname == host and url.path.endswith("/models"):
                calls.append(request.headers.get("authorization") == "Bearer " + fake)
                return route.fulfill(status=200, body=json.dumps({"data": [{"id": "test-model"}]}),
                                     content_type="application/json",
                                     headers={"Access-Control-Allow-Origin": "*"})
            if "authorization" in request.headers:
                wrong.append(url.hostname)
            route.abort()

        trial.route("**/*", intercept)
        trial.goto(page.url, wait_until="domcontentloaded")
        trial.locator("#ask").click()
        choice = trial.locator("#provider-choice")
        choice.wait_for(timeout=15000)
        field = trial.locator("#ns-key")
        if provider == "OpenAI":
            field.fill("unrecognized-credential")
            trial.locator("#ns-apply").click()
            assert not calls and choice.input_value() == ""
            field.fill("gsk_fictional-test-only")
            assert choice.input_value() == "Groq"
        choice.select_option(provider)
        assert not field.input_value() and host in trial.locator("#provider-destination").inner_text()
        if provider == "OpenAI":
            field.fill("AQ.fictional-test-only")
            assert not field.input_value() and not calls
        trial.locator("#ns-model").fill("test-model")
        field.fill(fake)
        assert trial.locator("#ns-model").input_value() == "test-model"
        with trial.expect_response(lambda res: urlparse(res.url).path.endswith("/models"), timeout=10000):
            trial.locator("#ns-apply").click()
        trial.wait_for_load_state("domcontentloaded")
        assert calls == [True] and not wrong, (provider, len(calls), wrong)
        print(provider, "mocked catalog request passed", flush=True)
        trial.close()


def run(base):
    problems = set()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1366, "height": 768})
        page.set_default_timeout(12000)
        page.set_default_navigation_timeout(60000)
        page.on("pageerror", lambda error: problems.add(str(error)[:170]))

        def record(request):
            url = urlparse(request.url)
            if url.scheme not in ("http", "https"):
                return
            if url.netloc == urlparse(base).netloc:
                if url.path.startswith("/api/"):
                    problems.add("Unexpected backend request " + url.path)
            elif url.hostname in ("localhost", "127.0.0.1", "::1"):
                problems.add("Loopback request " + url.path)

        page.on("request", record)
        page.on("response", lambda response: problems.add(str(response.status) + " " +
                urlparse(response.url).path[:100]) if response.status >= 400 and
                urlparse(response.url).netloc == urlparse(base).netloc else None)
        page.goto(base + "/#home", wait_until="domcontentloaded")
        page.wait_for_selector("html[data-public-demo]", state="attached")
        page.wait_for_selector("#explore-grid .listing-card",timeout=30000)
        assert page.locator('#explore-source').inner_text().startswith('Browser index')
        assert not page.locator('#atlas canvas').count()
        check_layout_switch(page)
        page.locator('.earth-marker[data-place="Hyderabad"]').click()
        page.wait_for_selector('#explore-criteria button')
        assert 'Hyderabad' in page.locator('#result-heading').inner_text()
        page.locator('#explore-reset').click()
        page.wait_for_selector('#explore-grid:not([aria-busy]) article')
        page.locator('#all-hubs').click()
        page.wait_for_selector('#globe-stage:not([aria-busy]) canvas,#globe-note:not(:empty)')
        page.locator('#hub-query').fill('Bangalore')
        assert page.locator('#hub-choices button').count()==1
        page.locator('#hub-query').press('Enter')
        page.wait_for_selector('#explore-criteria button')
        assert 'Bengaluru' in page.locator('#explore-criteria').inner_text()
        page.locator('#explore-reset').click()
        search=page.locator('#explore-query')
        search.fill('AI startups in Bangalore')
        search.press('Enter')
        page.wait_for_selector('#explore-grid article[data-kind="companies"]')
        assert 'Bengaluru' in page.locator('#explore-grid article').first.inner_text()
        page.locator('#explore-grid .listing-title').first.click()
        assert 'Why this matched' in page.locator('#listing-drawer').inner_text()
        page.locator('#listing-drawer .save-listing').click()
        page.keyboard.press('Escape')
        page.locator('#show').click()
        assert page.locator('#saved [data-kind=company]').count()==1
        page.keyboard.press('Escape')
        print('Home, browser search, city aliases and saved companies passed',flush=True)
        page.locator('#more-trigger').click()
        page.locator('#more-views a[href="#discover"]').click()
        page.wait_for_selector('body[data-screen=discover]')
        page.wait_for_function("document.getElementById('country')?.value === 'IN'")
        if not page.locator("#city-query").is_visible():
            page.locator("#scout-location").click()
        page.locator("#city-query").fill("Hyderabad")
        page.locator("#city-query").press("Enter")
        page.locator("#scout-matches").click()
        # Early responses can contain only the two hand-curated companies.
        page.wait_for_function("""() => {
            const count = document.getElementById('scope-note').innerText.replaceAll(',', '')
            return parseInt(count, 10) >= 800 &&
                document.getElementById('scout-overview').innerText.includes('mapped by area')
        }""", timeout=30000)
        print("Hyderabad", ascii(page.locator("#scout-overview").inner_text()[:60]), flush=True)
        page.locator("#pin-breakdown button").filter(has_text="curated office").click()
        page.locator("#company-group-rows").get_by_role("button").first.click()
        pin = page.locator('#company-profile a[href^="#world?office="]')
        assert pin.get_attribute("href").startswith("#world?office=")
        page.keyboard.press("Escape")
        page.keyboard.press("Escape")
        page.locator("#scout-request").fill("Python jobs in Hyderabad")
        page.locator("#scout-request").press("Enter")
        page.wait_for_function("document.getElementById('brief-status').textContent.includes('Local filters applied')")
        page.keyboard.press("Escape")
        page.locator("#ask").click()
        page.wait_for_selector("#bot[open] #ns-input", state="attached")
        page.keyboard.press("Escape")
        print("Browser scout and chat interface opened", flush=True)
        if "--providers" in sys.argv:
            check_providers(page)
        page.goto(base + "/#referrals")
        def click(label):
            page.get_by_role("button", name=label, exact=True).click()
        click('Try 20 demo agents')
        page.locator('.ref-modes button').first.click()
        click("Run screening")
        click("Share sample answer")
        click("Referrer approves")
        assert "1 / 2 approvals" in page.locator(".ref-path").inner_text()
        click("Candidate approves")
        assert "Connected" in page.locator(".ref-scene").inner_text()
        click("Reset practice")
        def scenario(field, value, reason):
            page.locator(".ref-board").get_by_label(field, exact=True).select_option(value)
            click("Run screening")
            assert reason in page.locator(".ref-columns").inner_text()
        scenario("Skill", "Rust", "Stopped before contact")
        page.locator(".ref-board").get_by_label("Skill", exact=True).select_option("Python")
        scenario("Referrer availability", "Paused", "Requests paused")
        page.locator(".ref-board").get_by_label("Referrer availability", exact=True).select_option("Accepting")
        scenario("Testing evidence", "Missing", "No saved project answer")
        page.goto(base + "/#opportunities")
        page.locator(".ref-modes button").last.click()
        page.locator(".ref-jobs article button").first.click()
        page.wait_for_selector(".ref-scope")
        click("Clear filter")
        for width, height in [(1366, 768), (390, 844)]:
            page.set_viewport_size({"width": width, "height": height})
            for route in ("home", "discover", "opportunities", "projects", "builders", "messages", "profile", "agent", "startups", "referrals", "workspace", "mission", "studio", "playground", "knowledge"):
                primary=page.locator(f'#primary-links a[href="#{route}"],#my-profile[href="#{route}"],#my-agent[href="#{route}"]')
                if primary.count():
                    primary.click()
                else:
                    page.locator('#more-trigger').click()
                    destination = page.locator(f'#more-views a[href="#{route}"]')
                    if destination.count():
                        destination.click()
                    else:
                        page.locator('#more-views [data-launch="work-menu"]').click()
                        page.locator(f'#route-jumps a[href="#{route}"]').click()
                page.wait_for_selector('body[data-screen="' + route + '"]', state="attached")
                if not page.locator('#more-trigger').is_visible() or page.locator('#more-views').is_visible():
                    problems.add('Navigation after '+route)
                if route=='home':
                    page.wait_for_selector('#explore-grid article')
                    body=page.locator('#home').inner_text()
                elif route != "discover":
                    page.locator("#content[aria-busy]").wait_for(state="detached")
                    page.wait_for_selector({'mission':'.mc-strip','studio':'.wf-node'}.get(route,'#content > *:visible'))
                    body = page.locator("#content").inner_text()
                    if not body.strip():
                        problems.add(route + " " + page.locator("#feedback").inner_text()[:100])
                else:
                    body = page.locator("#discover").inner_text()
                if page.evaluate("document.documentElement.scrollWidth > innerWidth + 2"):
                    problems.add(f"Overflow at {width} on {route}")
                print(width, route, len(body), ascii(body[:58].replace("\n", " ")), flush=True)
        browser.close()
    if problems:
        raise SystemExit("\n".join(sorted(problems)))


def check_preview(base):
    if "--visuals" in sys.argv:
        from visual_checks import check_visuals
        check_visuals(base, sys.argv[sys.argv.index("--visuals") + 1:])
    else:
        run(base)


if __name__ == "__main__":
    if len(sys.argv) > 1 and not sys.argv[1].startswith("--"):
        check_preview(sys.argv[1].rstrip("/"))
    else:
        directory = Path(__file__).resolve().parents[1] / "dist"
        with PreviewServer(("127.0.0.1", 0), partial(Handler, directory=directory)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                check_preview(f"http://127.0.0.1:{server.server_port}")
            finally:
                server.shutdown()
