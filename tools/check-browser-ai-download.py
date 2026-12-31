"""Verify lazy model loading, progress, cancellation and retry with simulated weights."""
import argparse
from contextlib import nullcontext

from playwright.sync_api import expect, sync_playwright
import check_wwaw


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--base", help="Deployed HTTPS origin. Defaults to the local static export.")
args = parser.parse_args()
target = nullcontext(args.base.rstrip("/") + "/") if args.base else check_wwaw.preview()

with target as url, sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.add_init_script("""(() => {
        const original = window.fetch;
        window.modelRequests = [];
        window.fetch = (resource, options) => {
            const url = new URL(resource instanceof Request ? resource.url : resource, location.href);
            if (!url.pathname.toLowerCase().endsWith('.gguf')) return original(resource, options);
            window.modelRequests.push(url.pathname.split('/').at(-1));
            if (window.modelRequests.length > 1) return Promise.resolve(new Response(null, {status: 404}));
            const body = new ReadableStream({
                start(stream) {
                    stream.enqueue(new Uint8Array(1_000_000));
                    options.signal.addEventListener('abort', () => stream.error(options.signal.reason), {once:true});
                }
            });
            return Promise.resolve(new Response(body));
        };
    })()""")
    page.goto(url + "#world", wait_until="domcontentloaded")
    expect(page.locator("#hyd-dock")).to_be_visible(timeout=25000)
    assert page.evaluate("window.modelRequests") == []
    panel = page.locator("#browser-advisor")
    summary = panel.locator("summary")
    summary.click()
    status = panel.get_by_role("status")
    cancel = panel.get_by_role("button", name="Cancel download")
    expect(status).to_have_text("Downloading SmolLM2 · 1%")
    assert page.evaluate("window.modelRequests") in (
        ["smollm2.gguf"], ["SmolLM2-135M-Instruct-Q4_0.gguf"]
    )
    cancel.click()
    expect(status).to_contain_text("Download cancelled")
    expect(cancel).to_be_hidden()
    summary.click()
    expect(panel).not_to_have_attribute("open", "")
    summary.click()
    expect(status).to_contain_text("Auto-load unavailable")
    names = page.evaluate("window.modelRequests")
    assert len(names) == 2 and names[0] == names[1]
    print("No eager model download. SmolLM2 progress, cancellation and retry passed.")
    browser.close()
