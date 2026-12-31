"""Exercise the message review while the optional provider UI is loading."""

import argparse
from contextlib import nullcontext

from playwright.sync_api import expect, sync_playwright

from check_wwaw import preview


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="Deployed HTTPS origin. Defaults to the local static export.")
    args = parser.parse_args()
    target = nullcontext(args.base.rstrip("/") + "/") if args.base else preview()
    draft = "Please explain what this site can do."

    with target as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(service_workers="block")
        delayed = []
        writes = []
        page.route("**/assets/provider-picker.js", lambda route: delayed.append(route))

        def block_writes(route):
            if route.request.method == "POST":
                writes.append(route.request.method)
                route.abort()
            else:
                route.fallback()

        page.route("**/*", block_writes)
        page.goto(base + "#agent", wait_until="domcontentloaded")
        page.locator("#ask").click()
        prompt = page.locator("#ns-input")
        prompt.fill(draft)
        prompt.press("Enter")
        expect(page.locator("#chat-review")).to_be_visible()
        expect(page.locator("#review-text")).to_have_text(draft)
        assert len(delayed) == 1, "The provider UI must still be waiting during message review"
        page.locator("#review-edit").click()
        expect(prompt).to_be_focused()
        expect(prompt).to_have_value(draft)
        assert not writes, "The browser sent a POST before approval"
        delayed.pop().continue_()
        expect(page.locator("#provider-choice")).to_have_count(1)
        print("Delayed provider UI preserved message review, draft and cancellation.")
        browser.close()


if __name__ == "__main__":
    main()
