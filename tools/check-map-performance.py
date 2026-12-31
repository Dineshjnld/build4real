"""Measure map readiness and resource use on a deployed HTTPS origin."""

import argparse
import json
from time import perf_counter

from playwright.sync_api import expect, sync_playwright


GPU_COUNTERS = """() => {
    const counts = { draw_calls: 0, buffer_upload_calls: 0 };
    for (const Context of [WebGLRenderingContext, WebGL2RenderingContext]) {
        for (const [metric, methods] of Object.entries({
            draw_calls: ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'],
            buffer_upload_calls: ['bufferData', 'bufferSubData']
        })) {
            for (const name of methods) {
                if (!Object.hasOwn(Context.prototype, name)) continue;
                const call = Context.prototype[name];
                Context.prototype[name] = function (...args) {
                    counts[metric]++;
                    return Reflect.apply(call, this, args);
                };
            }
        }
    }
    window.mapGpuCounters = counts;
}"""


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
    parser.add_argument("--motion", action="store_true", help="Measure moving, paused and resumed map work.")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        if args.motion:
            page.add_init_script(f"({GPU_COUNTERS})()")
        page.goto(args.base.rstrip("/") + "/#agent", wait_until="domcontentloaded")
        expect(page.locator("body")).to_have_attribute("data-screen", "agent")
        metrics = page.context.new_cdp_session(page)
        metrics.send("Performance.enable")
        report = {}
        for phase in ("first_entry", "repeat_entry"):
            report[phase] = measure(page, metrics, "world?office=Infosys")
            if phase == "repeat_entry" and args.motion:
                report["motion"] = measure_motion(page, metrics)
            page.evaluate("location.hash = 'agent'")
            expect(page.locator("body")).to_have_attribute("data-screen", "agent")
            expect(page.locator(".city-actors")).to_be_hidden()
        print(json.dumps(report, indent=2))
        browser.close()


def measure_motion(page, metrics):
    page.emulate_media(reduced_motion="no-preference")
    pause = page.locator("#tour-pause")
    phases = {}
    for state in ("moving", "paused", "resumed"):
        if state != "moving":
            pause.click()
        expect(pause).to_have_text("Resume" if state == "paused" else "Pause")
        page.wait_for_timeout(700)
        before = page.evaluate("window.mapGpuCounters")
        started = perf_counter()
        tasks_before = next(item["value"] for item in metrics.send("Performance.getMetrics")["metrics"]
                            if item["name"] == "TaskDuration")
        page.wait_for_timeout(3000)
        after = page.evaluate("window.mapGpuCounters")
        tasks_after = next(item["value"] for item in metrics.send("Performance.getMetrics")["metrics"]
                           if item["name"] == "TaskDuration")
        phases[state] = {
            "sample_seconds": round(perf_counter() - started, 2),
            "main_thread_task_seconds": round(tasks_after - tasks_before, 2),
            **{name: value - before[name] for name, value in after.items()},
        }
    return phases


if __name__ == "__main__":
    main()
