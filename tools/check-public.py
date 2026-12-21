"""Check the exported static site locally or pass its HTTPS URL as the first argument."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import sys

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *args):
        pass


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
        for width, height in [(1366, 768), (390, 844)]:
            page.set_viewport_size({"width": width, "height": height})
            for route in ("discover", "opportunities", "projects", "builders", "startups", "workspace"):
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
    if len(sys.argv) > 1:
        run(sys.argv[1].rstrip("/"))
    else:
        directory = Path(__file__).resolve().parents[1] / "dist"
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=directory)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                run(f"http://127.0.0.1:{server.server_port}")
            finally:
                server.shutdown()
