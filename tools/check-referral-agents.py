"""Exercise a consented referral between two disposable profiles."""
import argparse
from contextlib import ExitStack
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--publish-temporary-test-on-render", action="store_true")
args = parser.parse_args()
ORIGIN = "https://build4real-app.onrender.com" if args.publish_temporary_test_on_render else "http://127.0.0.1:8746"
API = ORIGIN + "/api/workspace"
TOKEN = uuid4().hex[:12]
SEEKER, REFERRER = "QA Fern " + TOKEN, "QA Cedar " + TOKEN
ROLE = "SandSpace Technologies · Software Trainee · Vijayawada"
PROJECT = "Weather viewer " + TOKEN
ANSWER = "I tested missing units and temperature conversions " + TOKEN
PRIVATE = "Private debugging detail " + TOKEN


def workspace(context):
    response = context.request.get(API, max_redirects=0)
    assert response.ok, ("workspace", response.status)
    return response.json()


def post(context, op, **fields):
    response = context.request.post(API, headers={"Origin": ORIGIN}, max_redirects=0,
                                    data={"op": op, "confirm": True, **fields})
    assert response.ok, (op, response.status)
    return response.json().get("id")


def clean_up(context, alias):
    assert workspace(context)["profile"]["alias"] == alias
    post(context, "delete")
    assert workspace(context)["profile"] is None


def assert_private(page):
    recorded = page.evaluate("""JSON.stringify({
        local: localStorage, session: sessionStorage, telemetry: window.exchangeEvents
    })""")
    for text in (PROJECT, ANSWER, PRIVATE):
        assert text not in recorded, "Private content persisted in storage or events"
    assert PRIVATE not in page.locator("body").text_content(), "Unrelated note appeared in page"


def check_layout(page, panel):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert panel.evaluate("el => el.scrollWidth <= el.clientWidth + 1")


def exchange(page, owner, peer, provider):
    page.goto(ORIGIN + "/#agent/exchanges", wait_until="domcontentloaded")
    activity = page.locator("#content .rx-activity")
    expect(activity).to_contain_text(owner + "’s agent")
    assert all(value not in activity.text_content() for value in (peer, PROJECT, ANSWER, PRIVATE))
    check_layout(page, activity)
    activity.locator(".rx-open").click()
    expect(page).to_have_url(ORIGIN + "/#messages/referrals")
    thread = page.locator("#content .rx-thread")
    expect(thread.locator(".rx-project")).to_contain_text(PROJECT)
    expect(thread.locator(".rx-question")).to_contain_text("How did you test the project?")
    speaker = thread.locator(".rx-question" if provider else ".rx-project")
    expect(speaker).to_contain_text(owner + "’s agent")
    assert peer not in thread.text_content()
    expect(thread.locator(".rx-response")).to_have_count(0)
    expect(thread.get_by_role("button", name="Preview answer")).to_have_count(0 if provider else 1)
    check_layout(page, thread)
    assert_private(page)
    return thread


def log(page, label):
    page.evaluate("location.hash='agent/log'")
    page.get_by_label("Filter activity").select_option("Referrals")
    events = page.locator("#content .own-events")
    expect(events).to_contain_text(label)
    assert all(value not in events.text_content() for value in (PROJECT, ANSWER, PRIVATE))
    assert_private(page)


def verify(browser):
    errors, writes, blocked = [], [], []

    def local(route):
        request = route.request
        # The app checks for a companion service every ten seconds when offline.
        # Verify the fixed health probe, then prevent it from leaving Chromium.
        if request.url == "http://127.0.0.1:8748/status":
            if request.method != "POST" or request.post_data != "status":
                blocked.append("invalid status probe")
            route.abort()
            return
        # Map initialization independently requests the default India view.
        # Inspect this loopback payload for private data and keep the map offline.
        if request.url == "http://127.0.0.1:8748/india":
            if request.method != "POST" or TOKEN in (request.post_data or ""):
                blocked.append("invalid map initialization")
            route.abort()
            return
        if not request.url.startswith(ORIGIN + "/") or "/api/ai/" in request.url:
            target = urlsplit(request.url)
            blocked.append((request.resource_type, target.hostname, target.port, target.path))
            route.abort()
            return
        if request.method != "GET":
            if request.url != API or request.method != "POST":
                blocked.append(request.method)
                route.abort()
                return
            body = request.post_data_json
            if body.get("op") != "respond_screening" or body.get("id") != thread_id:
                blocked.append("unexpected write")
                route.abort()
                return
            writes.append(body)
        route.continue_()

    def member(stack, alias, width):
        context = browser.new_context(viewport={"width": width, "height": 900},
                                      reduced_motion="reduce", service_workers="block")
        stack.callback(context.close)
        context.route("**/*", local)
        if hasattr(context, "route_web_socket"):
            context.route_web_socket("**/*", lambda ws: ws.close())
        context.add_init_script("""
            window.exchangeEvents = [];
            for (const type of ['b4r:personal-agent','b4r:action-saved']) {
                window.addEventListener(type, e => window.exchangeEvents.push(e.detail));
            }
        """)
        assert workspace(context)["profile"] is None
        post(context, "start", alias=alias, adult=True, consent=True)
        stack.callback(clean_up, context, alias)
        assert workspace(context)["profile"]["alias"] == alias
        page = context.new_page()
        page.set_default_timeout(30000)
        page.set_default_navigation_timeout(90000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        return page

    with ExitStack() as stack:
        a, b = member(stack, SEEKER, 1366), member(stack, REFERRER, 390)
        revision = post(a.context, "agent_memory", skill="Python", interest="Software", years=2,
                        project=PROJECT, testing=ANSWER, debugging=PRIVATE)
        offer = post(b.context, "offer_referral", job=ROLE, skill="Python", years=2, topic="testing")
        thread_id = post(a.context, "request_referral", id=offer, revision=revision)
        print("Synthetic request created", flush=True)
        applicant = exchange(a, SEEKER, REFERRER, False)
        provider = exchange(b, REFERRER, SEEKER, True)
        expect(b.get_by_role("button", name="Approve introduction")).to_have_count(0)
        preview = applicant.get_by_role("button", name="Preview answer")
        fields = a.locator("#fields")
        preview.click()
        expect(fields).to_contain_text(ANSWER)
        expect(fields.locator("[name=confirm]")).not_to_be_checked()
        assert_private(a)
        a.keyboard.press("Escape")
        expect(fields).to_be_empty()
        assert not writes
        assert workspace(b.context)["referrals"]["threads"][0]["evidence"] is None
        assert ANSWER not in b.locator("body").text_content()
        print("Private draft cancelled without disclosure", flush=True)
        preview.click()
        expect(fields).to_contain_text(ANSWER)
        fields.locator("[name=confirm]").check()
        fields.locator("[type=submit]").click()
        expect(a.locator("#editor")).to_be_hidden()
        expect(applicant.locator(".rx-response")).to_contain_text(ANSWER)
        assert len(writes) == 1
        assert writes[0]["decision"] == "share" and writes[0]["topic"] == "testing" and writes[0]["confirm"]
        assert not any(text in str(writes) for text in (ANSWER, PRIVATE, PROJECT))
        expect(provider.locator(".rx-response")).to_contain_text(ANSWER)
        expect(provider.get_by_role("button", name="Withdraw answer")).to_have_count(0)
        expect(applicant.get_by_role("button", name="Withdraw answer")).to_be_visible()
        expect(b.get_by_role("button", name="Approve introduction", exact=True)).to_be_visible()
        for page, panel, peer in [(a, applicant, REFERRER), (b, provider, SEEKER)]:
            assert peer not in panel.text_content()
            check_layout(page, panel)
            assert_private(page)
        log(a, "Approved answer shared")
        log(b, "Approved answer received")
        post(b.context, "approve_referral", id=thread_id)
        assert REFERRER not in str(workspace(a.context)["referrals"]["threads"])
        post(a.context, "approve_referral", id=thread_id)
        for page, peer in [(a, REFERRER), (b, SEEKER)]:
            page.goto(ORIGIN + "/#messages/referrals/" + thread_id, wait_until="domcontentloaded")
            expect(page.locator("#content")).to_contain_text(peer)
            expect(page.locator("#content [tabindex='-1']:focus")).to_contain_text(peer)
        for sender, recipient in [(a, b), (b, a)]:
            message = "QA private note " + uuid4().hex
            post(sender.context, "referral_note", id=thread_id, body=message, requestId=str(uuid4()))
            expect(recipient.locator("#content")).to_contain_text(message)
        print("Mutual approval and two-way referral messages passed without reload", flush=True)
        assert not blocked, blocked
        assert not errors, errors
    print("PASS private referral exchange, approved reply, alias gates, activity log, layout and cleanup")


if __name__ == "__main__":
    expect.set_options(timeout=30000)
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(timeout=90000)
        try:
            verify(chromium)
        finally:
            chromium.close()
