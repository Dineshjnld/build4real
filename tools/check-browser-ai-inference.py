"""Download the pinned SmolLM2 and verify real browser CPU inference and reuse."""

import argparse
from time import perf_counter
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="https://build4real.onrender.com")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader", "--disable-webgpu"])
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        requests = []
        page.on("request", lambda request: requests.append(urlsplit(request.url))
                if urlsplit(request.url).path.lower().endswith(".gguf") else None)
        page.goto(args.base.rstrip("/") + "/#world?office=Infosys", wait_until="domcontentloaded")
        advisor = page.locator("#browser-advisor")
        status = advisor.get_by_role("status")
        expect(advisor.locator("summary")).to_be_visible(timeout=30000)
        assert not requests, "Model weights were requested before Browser AI was opened"
        started = perf_counter()
        advisor.locator("summary").click()
        expect(status).to_have_text("SmolLM2 ready · CPU", timeout=120000)
        print(f"CPU ready after real download in {perf_counter() - started:.2f}s", flush=True)
        assert requests and requests[0].hostname == "huggingface.co"
        assert requests[0].path.endswith("/SmolLM2-135M-Instruct-Q4_0.gguf")

        started = perf_counter()
        result = page.evaluate("""async () => {
            const {explainLocal} = await import('/assets/local-advisor.js');
            let generated;
            const answer = await explainLocal({
                role: 'Python developer', skill: 'Python', experience: '3 years', minimum: '2 years'
            }, AbortSignal.timeout(60000), (_, accepted) => { generated = accepted });
            return { answer, generated };
        }""")
        assert all(fact in result["answer"] for fact in ("Python", "3 years", "2 years"))
        print(f"CPU inference in {perf_counter() - started:.2f}s. Generated draft accepted: {result['generated']}",
              flush=True)
        requests.clear()
        page.reload(wait_until="domcontentloaded")
        advisor.locator("summary").click(timeout=30000)
        expect(status).to_have_text("SmolLM2 ready · CPU", timeout=45000)
        assert not requests, "Reload downloaded weights again instead of using the local cache"
        print("Reused the saved model without another weights request.")
        browser.close()


if __name__ == "__main__":
    main()
