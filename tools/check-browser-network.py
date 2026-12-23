"""Exercise the exported browser network locally or pass a deployed HTTPS URL.

Only static site reads may leave the browser. Model responses are scripted in
Playwright and use an inert marker to check key handling.
"""
from contextlib import nullcontext
import json
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from check_wwaw import preview


CANARY = "fictional-canary"
SCENARIOS = {
    "referral_guide": ("What would a referrer ask about testing?", "website_read_referral_example",
                       {"topic": "testing"}, "question"),
    "project_lead": ("What is the review check for sample task 1?", "website_read_project_brief",
                     {"id": 1}, "done"),
    "matcher": ("Find a Python task under two hours", "website_read_open_tasks",
                {"skill": "Python", "minutes": 119}, "tasks"),
    "directory_scout": ("Which companies are in Nellore?", "website_read_directory",
                        {"kind": "companies", "city": "Nellore", "keyword": "Any"}, "results"),
}


def check(browser, base):
    page = browser.new_page(service_workers="block", reduced_motion="reduce")
    calls = []
    leaks = []

    def intercept(route):
        request = route.request
        if request.url == endpoint and request.method == "POST":
            calls.append(request)
            number = len(calls)
            if number <= 2:
                name, args = steps[number - 1]
                function = {"name": name, "arguments": json.dumps(args)}
                delta = {"tool_calls": [{"index": 0, "id": f"fixture{number}",
                                          "type": "function", "function": function}]}
            else:
                delta = {"content": "Scripted review"}
            event = json.dumps({"choices": [{"index": 0, "delta": delta}]})
            route.fulfill(status=200, headers={"Content-Type": "text/event-stream",
                                               "Access-Control-Allow-Origin": "*"},
                          body=f"data: {event}\n\ndata: [DONE]\n\n")
        elif request.url == endpoint and request.method == "OPTIONS":
            route.fulfill(status=204, headers={"Access-Control-Allow-Origin": "*",
                                               "Access-Control-Allow-Headers": "authorization,content-type",
                                               "Access-Control-Allow-Methods": "POST"})
        elif CANARY in str((request.url, request.headers, request.post_data)):
            leaks.append(urlsplit(request.url).hostname)
            route.abort()
        elif request.url.startswith(base) and request.method == "GET":
            route.continue_()
        else:
            route.abort()

    endpoint = ""
    page.route("**/*", intercept)
    response = page.goto(base + "#agent", timeout=90000, wait_until="domcontentloaded")
    assert response and response.ok, f"Could not open {base}"
    page.wait_for_selector(".own-activity")
    page.wait_for_function("!!window.__nsweb?.trace")
    missing = page.evaluate("""async () => {
        const {Engine} = await import('/runtime/engine.js')
        const engine = new Engine({originUrl: location.origin})
        await engine.loadTop()
        try { await engine.run('Find a Python task under two hours') }
        catch (err) { return /key is required/i.test(err.message) }
        return false
    }""")
    assert missing and not calls, "Expected the browser to reject missing credentials"
    for agent, (question, tool, arguments, field) in SCENARIOS.items():
        calls.clear()
        steps = [(agent, {"request": question}), (tool, arguments)]
        options = {"byokKey": CANARY}
        if agent == "matcher":
            options.update(routerOverride="https://api.openai.com/v1", modelOverride="gpt-4o-mini")
        endpoint = options.get("routerOverride", "https://api.otari.ai/api/v1") + "/chat/completions"
        result = page.evaluate("""async ([options, question]) => {
            const {Engine} = await import('/runtime/engine.js')
            const engine = new Engine({originUrl: location.origin, trace: window.__nsweb.trace, ...options})
            await engine.loadTop()
            const response = await engine.run(question)
            return [response, JSON.stringify(engine.trace.events).includes(options.byokKey)]
        }""", [options, question])
        assert result == ["Scripted review", False], agent
        expected = {"directory_scout": "Directory scout", "project_lead": "Project lead",
                    "referral_guide": "Referral guide", "matcher": "Task matcher"}[agent]
        assert page.locator(".own-activity strong").inner_text() == expected + " returned a result", agent
        assert len(calls) == 4 and not leaks, (agent, len(calls), leaks)
        assert all(r.headers.get("authorization") == "Bearer " + CANARY
                   and CANARY not in r.post_data for r in calls)
        model = options.get("modelOverride", "alibaba/qwen3.8-flash")
        assert all(r.post_data_json["model"] == model for r in calls), model
        tools = [m["content"] for r in calls for m in r.post_data_json["messages"] if m["role"] == "tool"]
        receipts = [json.loads(text) for text in tools if "succeeded" in text]
        assert any(r["status"] == "succeeded" and r["result"][field] for r in receipts), agent
        if agent in ("referral_guide", "project_lead"):
            assert any(r["result"].get("sample") is True for r in receipts)
            assert all("notes" not in r["result"] and "answer" not in r["result"] for r in receipts)
        print(f"PASS {agent} via {model}, intercepted streaming, {tool} and trace isolation", flush=True)
    page.close()


if __name__ == "__main__":
    if len(sys.argv) > 1:
        base = sys.argv[1].rstrip("/") + "/"
        url = urlsplit(base)
        if not url.hostname or url.path != "/" or url.query or url.fragment or url.username or (
                url.scheme != "https" and not (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"})):
            raise SystemExit("Expected an HTTPS site root or a local HTTP preview")
        site = nullcontext(base)
    else:
        site = preview()
    with site as origin, sync_playwright() as pw:
        browser = pw.chromium.launch()
        check(browser, origin)
        browser.close()
