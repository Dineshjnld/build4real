"""Check the exported static site locally or pass its HTTPS URL as the first argument."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import sys
import json

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *args):
        pass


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
        page.goto(base + "/#discover", wait_until="domcontentloaded")
        page.wait_for_selector("html[data-public-demo]", state="attached")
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
        print("Hyderabad", page.locator("#scout-overview").inner_text()[:60].replace("\n", " "), flush=True)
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
            for route in ("discover", "opportunities", "projects", "builders", "startups", "referrals", "workspace"):
                page.goto(base + "/#" + route, wait_until="domcontentloaded")
                page.wait_for_selector('body[data-screen="' + route + '"]', state="attached")
                if route != "discover":
                    page.wait_for_function("!document.querySelector('#content[aria-busy]')")
                    body = page.locator("#content").inner_text()
                    if not body.strip():
                        problems.add(route + " " + page.locator("#feedback").inner_text()[:100])
                else:
                    body = page.locator("#discover").inner_text()
                if page.evaluate("document.documentElement.scrollWidth > innerWidth + 2"):
                    problems.add(f"Overflow at {width} on {route}")
                print(width, route, len(body), body[:58].replace("\n", " "), flush=True)
        browser.close()
    if problems:
        raise SystemExit("\n".join(sorted(problems)))


if __name__ == "__main__":
    if len(sys.argv) > 1 and not sys.argv[1].startswith("--"):
        run(sys.argv[1].rstrip("/"))
    else:
        directory = Path(__file__).resolve().parents[1] / "dist"
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=directory)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                run(f"http://127.0.0.1:{server.server_port}")
            finally:
                server.shutdown()
