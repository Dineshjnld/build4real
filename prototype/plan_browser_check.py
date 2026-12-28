"""Exercise the local app in a new Chromium context. Remove only its own profile."""
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:8746"
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--disable-webgl"])
    context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    expect.set_options(timeout=30000)

    def action(op, **values):
        result = context.request.post(base+"/api/workspace", headers={"Origin": base},
                                      data=dict(op=op, confirm=True, **values))
        assert result.ok, (op, result.status)
        return result.json()

    assert context.request.get(base+"/readyz").ok
    action("start", alias="Plan-"+uuid4().hex[:8], adult=True, consent=True)
    try:
        page.goto(base+"/", wait_until="domcontentloaded")
        page.wait_for_selector("body[data-world] #discover")
        page.goto(base+"/#home", wait_until="domcontentloaded")
        page.locator("#home .save-listing").first.click()
        page.click("#show")
        page.fill("#saved textarea", "Check requirements")
        page.once("dialog", lambda dialog: dialog.accept())
        page.get_by_text("Save to profile", exact=True).click()
        expect(page.locator(".plan-sync small")).to_contain_text("Saved the confirmed snapshot")
        assert action("load_plan")["entries"][0]["note"] == "Check requirements"
        page.reload(wait_until="domcontentloaded")
        page.click("#show")
        page.get_by_text("Merge saved plan", exact=True).click()
        expect(page.locator("#saved textarea")).to_have_value("Check requirements")
        assert not errors, errors
        print("PASS signed-in map, mobile tracker, database save and reload")
    finally:
        action("delete")
        browser.close()
