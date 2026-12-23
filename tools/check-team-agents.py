"""Exercise two synthetic teammates against the local Rust app on port 8746."""
import json
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


ORIGIN = "http://127.0.0.1:8746"
API = ORIGIN + "/api/workspace"
TOKEN = uuid4().hex[:12]
REVIEWER, CONTRIBUTOR = "QA Oak " + TOKEN, "QA Pine " + TOKEN
TASK = "Check seed dates " + TOKEN
CRITERIA = "Both date boundary tests pass " + TOKEN
APPLICATION = "Private approach " + TOKEN
EVIDENCE = "Private evidence " + TOKEN
HUMAN = "Human progress update " + TOKEN
DRAFT = "Unsent human draft " + TOKEN


def board(ctx):
    response = ctx.request.get(API + "?community_only=true", max_redirects=0)
    assert response.ok, ("board", response.status)
    return response.json()


def post(ctx, op, **values):
    response = ctx.request.post(API, headers={"Origin": ORIGIN}, max_redirects=0,
                                data={"op": op, **values})
    assert response.ok, (op, response.status)
    return response.json()


def project(ctx, uid):
    row = next(p for p in board(ctx)["projects"] if p["id"] == uid)
    assert row["owner"] == REVIEWER and row["task"] == TASK
    return row


def room(page):
    return page.locator("#content .team-room")


def check_layout(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert room(page).evaluate("el => el.scrollWidth <= el.clientWidth + 1")


def agent_notes(page):
    return room(page).locator("li.tr-agent-note")


def verify_feed(page, updates):
    expect(agent_notes(page)).to_have_count(len(updates))
    for i, (alias, note) in enumerate(updates):
        message = agent_notes(page).nth(i)
        expect(message.locator("strong")).to_have_text(alias)
        assert message.locator("span").text_content() == note
    check_layout(page)


def agent_room(page):
    return page.locator(".own-room").filter(has_text="Team QA " + TOKEN)


def check_history(owner, approved):
    owner.goto(ORIGIN + "/#agent/exchanges")
    thread = agent_room(owner)
    log = thread.locator("details:not(.project-agent)")
    log.locator("summary").click()
    expect(log.locator("p")).to_have_count(len(approved))
    for i, (alias, note) in enumerate(approved):
        expect(log.locator("strong").nth(i)).to_have_text("Posted by " + alias)
        assert log.locator("p").nth(i).text_content() == note.split("\n", 1)[1]
    assert not any(s in thread.inner_text() for s in [APPLICATION, EVIDENCE, HUMAN, DRAFT])
    owner.goto(ORIGIN + "/#agent/log")
    owner.get_by_label("Filter activity", exact=True).select_option(label="Projects")
    activity = owner.locator(".own-events")
    expect(activity).to_contain_text("Needs review")
    expect(activity).to_contain_text("Completed")
    expect(activity).not_to_contain_text(TOKEN)
    owner.goto(ORIGIN + "/#messages/team")
    verify_feed(owner, approved)


def share(page, partner_page, uid, sender, partner, topic, previous, *, from_agent=False):
    if from_agent:
        page.goto(ORIGIN + "/#agent/exchanges")
    container = agent_room(page) if from_agent else room(page)
    panel = container.locator(".project-agent")
    expect(panel.locator("summary")).to_contain_text(partner)
    panel.locator("summary").click()
    preview = panel.locator(".pa-preview")
    consent = panel.get_by_role("checkbox")
    submit = panel.locator(".pa-share")
    before = len(previous)
    for key, answer in [("task", TASK), ("status", "In review"), ("review", CRITERIA)]:
        panel.locator(f'[data-question="{key}"]').click()
        expect(preview).to_contain_text(answer)
        expect(submit).to_be_disabled()
        expect(consent).not_to_be_checked()
        text = preview.text_content()
        assert text.index(sender) < text.index(partner)
        assert not any(secret in text for secret in [APPLICATION, EVIDENCE, HUMAN, DRAFT])
        consent.check()
        expect(submit).to_be_enabled()
    panel.locator(".pa-discard").click()
    expect(preview).to_be_hidden()
    panel.locator(f'[data-question="{topic}"]').click()
    expect(consent).not_to_be_checked()
    consent.check()
    if from_agent:
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert container.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    else:
        draft = container.get_by_label("New team update")
        draft.fill(DRAFT)
        expect(submit).to_be_disabled()
        draft.fill("")
        expect(consent).not_to_be_checked()
        expect(submit).to_be_disabled()
        consent.check()
        check_layout(page)
    note = preview.text_content()
    assert note.startswith("[Rule-based team agents]\n") and len(note) <= 500
    # A preview and a checked box alone must leave the other session unchanged.
    state = project(partner_page.context, uid)
    assert len(state["updates"]) == before + 1  # includes one human message
    expect(agent_notes(partner_page)).to_have_count(before)
    with page.expect_response(lambda r: r.url == API and r.request.method == "POST") as result:
        submit.click()
    assert result.value.ok, result.value.status
    assert result.value.request.post_data_json == dict(
        op="update", id=uid, revision=state["revision"], note=note)
    previous.append((sender, note))
    if from_agent:
        expect(container.locator("details:not(.project-agent) p").last).to_have_text(note.split("\n", 1)[1])
        container.get_by_role("link", name="Open team discussion").click()
        expect(page).to_have_url(ORIGIN + "/#messages/team")
    verify_feed(page, previous)
    partner_page.reload()
    verify_feed(partner_page, previous)
    page.wait_for_function("window.qaAgentEvents.some(e => e.status === 'Shared')")
    events = page.evaluate("window.qaAgentEvents")
    assert any(e["action"] == "Project question" and e["status"] == "Preview ready" for e in events)
    assert any(e["action"] == "Project exchange" and e["status"] == "Shared" for e in events)
    assert all(set(e) <= {"kind", "action", "status", "detail"} for e in events)
    assert not any(secret in json.dumps(events) for secret in [TOKEN, uid, TASK, CRITERIA])


def run(browser):
    created, writes, errors = [], [], []
    uid = None

    def local_only(route):
        request = route.request
        if not request.url.startswith(ORIGIN + "/"):
            return route.abort()
        if request.method not in ("GET", "HEAD"):
            if request.url != API or request.method != "POST":
                return route.abort()
            body = request.post_data_json
            if not uid or body.get("id") != uid or body.get("op") != "update":
                errors.append("Unexpected browser write")
                return route.abort()
            writes.append(body)
        route.continue_()

    def member(alias, width):
        ctx = browser.new_context(viewport={"width": width, "height": 900},
                                  reduced_motion="reduce", service_workers="block")
        ctx.route("**/*", local_only)
        if hasattr(ctx, "route_web_socket"):
            ctx.route_web_socket("**/*", lambda ws: ws.close())
        ctx.add_init_script("""
            window.qaAgentEvents = [];
            window.addEventListener('b4r:personal-agent', e => {
              if (e.detail.kind === 'project') window.qaAgentEvents.push(e.detail)
            });
        """)
        assert board(ctx)["profile"] is None
        post(ctx, "start", alias=alias, adult=True, consent=True)
        created.append((ctx, alias))
        assert board(ctx)["profile"]["alias"] == alias
        page = ctx.new_page()
        page.set_default_timeout(25000)
        page.set_default_navigation_timeout(60000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        return page

    try:
        owner, helper = member(REVIEWER, 1366), member(CONTRIBUTOR, 375)
        a, b = owner.context, helper.context
        uid = post(a, "create", name="Team QA " + TOKEN, brief="Test calendar filters",
                   task=TASK, done=CRITERIA, skill="Python", minutes=45, publish=True)["id"]
        post(b, "apply", id=uid, revision=project(b, uid)["revision"], note=APPLICATION, confirm=True)
        helper.goto(ORIGIN + "/#messages/team")
        expect(helper.locator("#content .inbox-empty")).to_be_visible()
        expect(helper.locator(".project-agent")).to_have_count(0)
        pending = project(a, uid)
        request, = pending["requests"]
        assert request["alias"] == CONTRIBUTOR and request["note"] == APPLICATION
        post(a, "accept", id=uid, revision=pending["revision"], request=request["id"])
        helper.goto(ORIGIN + "/#projects")
        expect(room(helper)).to_contain_text(TASK)
        room(helper).get_by_label("New team update").fill(HUMAN)
        room(helper).get_by_role("button", name="Post update", exact=True).click()
        expect(room(helper).locator(".tr-thread li strong")).to_have_text(CONTRIBUTOR)
        expect(room(helper).locator(".tr-thread li span")).to_have_text(HUMAN)
        expect(agent_notes(helper)).to_have_count(0)
        active = room(helper).locator(".project-agent")
        active.locator("summary").click()
        active.locator('[data-question="status"]').click()
        expect(active.locator(".pa-preview")).to_contain_text("Active")
        active.locator(".pa-discard").click()
        assert [p["note"] for p in writes] == [HUMAN]
        post(b, "submit", id=uid, revision=project(b, uid)["revision"], evidence=EVIDENCE)
        helper.reload()
        owner.goto(ORIGIN + "/#messages/team")
        for page in [owner, helper]:
            expect(room(page)).to_contain_text("In review")
            room(page).locator(".tr-context summary").click()
            expect(room(page).locator(".tr-context")).to_contain_text(EVIDENCE)
            expect(room(page)).to_contain_text(HUMAN)
        approved = []
        share(owner, helper, uid, REVIEWER, CONTRIBUTOR, "review", approved)
        share(helper, owner, uid, CONTRIBUTOR, REVIEWER, "status", approved)
        share(helper, owner, uid, CONTRIBUTOR, REVIEWER, "task", approved, from_agent=True)
        check_history(owner, approved)
        assert [p["note"] for p in writes] == [HUMAN, *(note for _, note in approved)]
        for ctx in [a, b]:
            rows = project(ctx, uid)["updates"]
            assert [(r["alias"], r["note"]) for r in rows] == [(CONTRIBUTOR, HUMAN), *approved]
        post(a, "ship", id=uid, revision=project(a, uid)["revision"])
        for page in [owner, helper]:
            page.reload()
            expect(room(page)).to_contain_text("Read only")
            expect(room(page).locator(".project-agent, textarea")).to_have_count(0)
            verify_feed(page, approved)
        assert not errors, errors
    finally:
        failures = []
        for ctx, alias in created:
            try:
                current = board(ctx)["profile"]
                if not current or current["alias"] != alias:
                    raise RuntimeError("Unexpected session. Skipping cleanup for " + alias)
                post(ctx, "delete", confirm=True)
                assert board(ctx)["profile"] is None
            except Exception as exc:
                failures.append(str(exc))
        if failures:
            raise RuntimeError("Test profile cleanup failed", failures)


if __name__ == "__main__":
    expect.set_options(timeout=25000)
    with sync_playwright() as playwright:
        chromium = playwright.chromium
        channel = None if Path(chromium.executable_path).is_file() else "chrome"
        browser = chromium.launch(headless=True, channel=channel, timeout=120000,
                                  args=["--disable-background-networking", "--disable-sync"])
        try:
            run(browser)
        finally:
            browser.close()
    print("PASS two isolated teammates, approval, privacy, delivery, history, mobile layout and cleanup")
