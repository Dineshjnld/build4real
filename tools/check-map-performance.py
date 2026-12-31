"""Measure map readiness and resource use on a deployed HTTPS origin."""

import argparse
import json
from time import perf_counter

from playwright.sync_api import expect, sync_playwright


def measure(page, metrics, route):
    page.evaluate("performance.clearResourceTimings()")
    started = perf_counter()
    before = metrics.send("Performance.getMetrics")["metrics"]
    page.evaluate("(route) => { location.hash = route }", route)
    expect(page.locator(".city-actors.models-ready")).to_be_visible(timeout=45000)
    elapsed = perf_counter() - started
    after = metrics.send("Performance.getMetrics")["metrics"]
    previous = {item["name"]: item["value"] for item in before}
    current = {item["name"]: item["value"] for item in after}
    resources = page.evaluate("""() => {
        const entries = performance.getEntriesByType('resource');
        const sameOrigin = entries.filter(entry => new URL(entry.name).origin === location.origin);
        return {
            resources: entries.length,
            same_origin_transfer_bytes: sameOrigin.reduce((bytes, entry) => bytes + entry.transferSize, 0),
            largest_same_origin_transfers: sameOrigin.filter(entry => entry.transferSize > 0)
                .sort((a, b) => b.transferSize - a.transferSize).slice(0, 5)
                .map(entry => ({path: new URL(entry.name).pathname, bytes: entry.transferSize}))
        };
    }""")
    return {
        "ready_seconds": round(elapsed, 2),
        "main_thread_task_seconds": round(current["TaskDuration"] - previous["TaskDuration"], 2),
        "js_heap_used_mib": round(current["JSHeapUsedSize"] / 1024 ** 2, 1),
        **resources,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="https://build4real.onrender.com")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        page.goto(args.base.rstrip("/") + "/#agent", wait_until="domcontentloaded")
        expect(page.locator("body")).to_have_attribute("data-screen", "agent")
        metrics = page.context.new_cdp_session(page)
        metrics.send("Performance.enable")
        report = {}
        for phase in ("first_entry", "repeat_entry"):
            report[phase] = measure(page, metrics, "world?office=Infosys")
            page.evaluate("location.hash = 'agent'")
            expect(page.locator("body")).to_have_attribute("data-screen", "agent")
            expect(page.locator(".city-actors")).to_be_hidden()
        print(json.dumps(report, indent=2))
        browser.close()


if __name__ == "__main__":
    main()
