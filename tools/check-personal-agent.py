"""Personal job assistant, chat privacy, account transitions, layout and read-only operation."""
from pathlib import Path
from functools import partial
from threading import Thread
import runpy
import sys
import uuid
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "prototype"))
from layout_matrix_check import CHECK

OUT = ROOT / "output/playwright"
OUT.mkdir(exist_ok=True, parents=True)


def check(base, public):
    prefix = "public" if public else "local"
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 940}, reduced_motion="reduce")
        page.set_default_timeout(45000)
        q = page.locator
        issues = []
        writes = []
        page.on("pageerror", lambda exc: issues.append(str(exc)))
        page.on("request", lambda r: writes.append(r.url) if r.method == "POST" and r.url.startswith(base+"/api/") else None)

        def audit(name, widths=(1440, 1190, 1024, 991, 990, 768, 540, 430, 390, 360, 320)):
            for w in widths:
                page.set_viewport_size({"width": w, "height": 940 if w > 760 else 850})
                page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
                errors = page.evaluate(CHECK)
                if any(errors.values()):
                    issues.append([name, w, errors])
                if w in (1440, 390):
                    page.screenshot(path=OUT / f"personal-{prefix}-{name}-{w}.png", animations="disabled")
            page.set_viewport_size({"width": 1440, "height": 940})
            print(name, issues[-3:], flush=True)

        def ask(question):
            box = q(".own-composer input")
            total = q(".own-reply").count()
            box.fill(question)
            box.press("Enter")
            expect(q(".own-reply")).to_have_count(total + 1, timeout=30000)
            return q(".own-reply").last

        chat = q(".own-chat")

        def back_to_tasks():
            back = chat.get_by_role("button", name="Back to tasks", exact=True)
            if back.is_visible():
                back.click()
            else:
                chat.get_by_role("button", name="Clear chat", exact=True).click()
            expect(chat.locator(".own-starter[data-run=jobs]")).to_be_visible()

        def wait_for_run(container, phase):
            run = container.locator(".own-run").last
            expect(run).to_have_attribute("data-phase", phase, timeout=30000)
            expect(run.locator(".own-turn").first).to_be_visible()
            return run

        def decide(container, approve, decline, *, share, preview):
            run = wait_for_run(container, "review")
            draft = container.locator(".own-draft")
            expect(draft).to_be_visible()
            expect(draft).to_contain_text(preview)
            allow = draft.get_by_role("button", name=approve, exact=True)
            skip = draft.get_by_role("button", name=decline, exact=True)
            expect(allow).to_be_enabled()
            expect(skip).to_be_enabled()
            assert not writes, writes
            decision = allow if share else skip
            decision.click()
            expect(run).to_have_attribute("data-phase", "completed" if share else "declined")
            expect(allow).not_to_be_visible()
            expect(skip).not_to_be_visible()
            assert not writes, writes
            if share:
                expect(run).to_contain_text(preview)
            else:
                expect(run).not_to_contain_text(preview)

        def api(op, **fields):
            result = page.request.post(base + "/api/workspace", headers={"Origin":base}, data={"op":op,"confirm":True,**fields})
            assert result.ok, (op,result.status)
            return result.json()

        created = False
        try:
            page.goto(base + "/#home",wait_until="domcontentloaded",timeout=90000)
            q("#my-agent").click()
            q(".own-composer").wait_for()
            page.evaluate("document.fonts.ready")
            expect(q('[data-agent-id="owner"]')).to_be_visible()
            expect(q(".own-pause")).to_be_disabled()
            audit("identity")
            q(".own-edit").click()
            q(".own-name input").fill("Finch")
            q('.own-name button[type="submit"]').click()
            expect(q(".own-details h2")).to_have_text("Finch")
            chat.locator(".own-starter[data-run=jobs]").click()
            jobs = wait_for_run(chat, "completed")
            if chat.locator(".own-job").count():
                first = chat.locator(".own-job a").first
                assert first.get_attribute("href").startswith("https://")
                expect(ask("Why job 1?")).to_contain_text("experience", ignore_case=True)
            else:
                expect(jobs).to_contain_text("No current matches")
            back_to_tasks()
            chat.locator(".own-starter[data-run=project]").click()
            decide(chat, "Approve sample plan", "Discard", share=True, preview="I’ll take")
            audit("project", (1440, 390, 320))
            back_to_tasks()
            chat.locator(".own-starter[data-run=referral]").click()
            decide(chat, "Approve demo reply", "Skip question", share=False, preview="pytest")
            back_to_tasks()
            reply = ask("Find jobs for me")
            print("job answer",reply.inner_text()[:125],flush=True)
            assert "did not respond" not in reply.inner_text()
            if reply.locator(".own-job").count():
                assert reply.locator(".own-job a").first.get_attribute("href").startswith("https://")
                expect(ask("Why job 1?")).to_contain_text("experience",ignore_case=True)
            audit("chat",(1440,390,320))
            expect(ask("Send my project notes to someone")).to_contain_text("Nothing was sent")
            expect(ask("Check my referral requests")).to_contain_text("referrer")
            assert not writes, writes
            q('.own-tab[href="#agent/log"]').click()
            expect(q(".own-events")).to_contain_text("Searched job listings",timeout=30000)
            audit("log",(1440,390,320))
            log = page.evaluate("sessionStorage.getItem('b4r.personal.events.v1')")
            assert log and all(x not in log for x in ("Finch","project notes","Check my referral"))
            page.reload(wait_until="domcontentloaded")
            expect(q(".own-events")).to_contain_text("Searched job listings",timeout=30000)
            q('.own-tab[href="#agent/exchanges"]').click()
            q(".own-exchanges").wait_for()
            audit("exchanges",(1440,390,320))
            demo = q(".own-practice")
            demo.get_by_role("button", name="Try a demo exchange", exact=True).click()
            decide(demo, "Approve demo reply", "Skip question", share=True, preview="pytest")
            assert "pytest" not in page.evaluate("sessionStorage.getItem('b4r.personal.events.v1') || ''")
            assert not writes, writes
            audit("demo",(1440,390,320))
            q(".own-tab[href='#agent']").click()
            q("#lab-theme").click()
            q(".own-chat").wait_for()
            audit("dark",(1440,390,320))
            if not public:
                alias = "DemoRobin"+uuid.uuid4().hex[:5]
                api("start",alias=alias,adult=True,consent=True)
                created = True
                page.reload(wait_until="domcontentloaded")
                expect(q(".own-details h2")).to_have_text(alias,timeout=30000)
                q('.own-settings a[href="#workspace/profile"]').click()
                q(".scout-switch [data-view=profile]").wait_for(state="attached")
                expect(q(".scout-studio[data-view=profile]")).to_be_visible()
                api("agent_memory",interest="Developer",skill="React",years=1,project="Built a test catalog")
                page.goto(base+"/#agent",wait_until="domcontentloaded")
                expect(q(".own-details h2")).to_have_text(alias,timeout=30000)
                expect(ask("Find jobs for me")).to_contain_text("saved skills")
                q('.own-settings a[href="#workspace/access"]').click()
                q(".scout-switch [data-view=access]").wait_for(state="attached")
                q(".schedule-card").first.wait_for()
                page.goto(base+"/#agent/log",wait_until="domcontentloaded")
                expect(q(".own-events")).to_contain_text("Checked job fit",timeout=30000)
                expect(q(".own-events")).not_to_contain_text("Searched job listings")
                api("delete")
                created = False
                page.reload(wait_until="domcontentloaded")
                expect(q(".own-events")).to_contain_text("No activity",timeout=30000)
                page.route("**/api/workspace*", lambda route: route.abort())
                q(".own-tab[href='#agent']").click()
                expect(q(".own-mode")).to_contain_text("offline",timeout=30000)
                assert not q(".own-details").get_by_text(alias).count()
            assert not issues, issues[:6]
            print("PASS personal agent",prefix,flush=True)
        finally:
            if created:
                api("delete")
            browser.close()


if __name__ == "__main__":
    if "--public" in sys.argv:
        setup=runpy.run_path(str(ROOT/"tools/check-public.py"))
        handler=partial(setup["Handler"],directory=ROOT/"dist")
        with setup["PreviewServer"](("127.0.0.1",0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try:
                check(f"http://127.0.0.1:{server.server_port}",True)
            finally:
                server.shutdown()
    else:
        check("http://127.0.0.1:8746",False)
