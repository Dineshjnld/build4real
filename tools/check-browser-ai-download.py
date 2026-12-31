"""Verify model progress, cancellation and retry without downloading weights."""
from playwright.sync_api import expect, sync_playwright
import check_wwaw


with check_wwaw.preview() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.add_init_script("""(() => {
        const original = window.fetch;
        let attempts = 0;
        window.fetch = (resource, options) => {
            if (!String(resource).endsWith('/assets/smollm2.gguf')) return original(resource, options);
            if (++attempts > 1) return Promise.resolve(new Response(null, {status: 404}));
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
    panel = page.locator("#browser-advisor")
    summary = panel.locator("summary")
    summary.click()
    status = panel.get_by_role("status")
    cancel = panel.get_by_role("button", name="Cancel download")
    expect(status).to_have_text("Downloading SmolLM2 · 1%")
    cancel.click()
    expect(status).to_contain_text("Download cancelled")
    expect(cancel).to_be_hidden()
    summary.click()
    expect(panel).not_to_have_attribute("open", "")
    summary.click()
    expect(status).to_contain_text("Auto-load unavailable")
    print("Browser model download progress, cancellation and retry passed")
    browser.close()
