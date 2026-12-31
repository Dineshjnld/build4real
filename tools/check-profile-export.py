"""Verify authenticated profile downloads through the browser."""

import argparse
import json
import uuid

from playwright.sync_api import expect, sync_playwright


def workspace(page, base, operation, **fields):
    response = page.request.post(
        base + "/api/workspace",
        headers={"Origin": base},
        data={"op": operation, "confirm": True, **fields},
    )
    assert response.ok, (operation, response.status)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8746")
    base = parser.parse_args().base.rstrip("/")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        pages = [browser.new_page(accept_downloads=True) for _ in range(2)]
        created = []
        suffix = uuid.uuid4().hex[:6]
        try:
            for index, (page, skill) in enumerate(zip(pages, ("React", "Python"))):
                alias = f"Export{index}{suffix}"
                page.goto(base + "/#profile", wait_until="domcontentloaded")
                expect(page.get_by_role("button", name="Sign in with a passkey")).to_be_visible()
                expect(page.get_by_text("Your profile data", exact=True)).to_have_count(0)
                workspace(page, base, "start", alias=alias, adult=True, consent=True)
                created.append(page)
                page.reload(wait_until="domcontentloaded")
                expect(page.get_by_role("button", name="Account and security")).to_be_visible()
                page.get_by_text("Your profile data", exact=True).click()
                project = f"Private project for {alias}"
                workspace(page, base, "agent_memory", interest="Developer", skill=skill, years=1, project=project)
                with page.expect_download() as event:
                    page.get_by_role("button", name="Download profile JSON").click()
                download = event.value
                assert download.suggested_filename == "build4real-profile.json"
                export = json.loads(download.path().read_text(encoding="utf-8"))
                assert set(export) == {"version", "profile", "matching"}
                assert set(export["profile"]) == {"alias", "skills", "availability", "sharing", "expires"}
                assert set(export["matching"]) <= {"skill", "years", "interest", "project", "paused", "tools", "skills"}
                assert export["profile"]["alias"] == alias
                assert export["matching"]["skill"] == skill
                assert export["matching"]["project"] == project
                assert f"Export{1-index}{suffix}" not in json.dumps(export)
            print("Profile export verified for signed-out visitors and two isolated accounts.")
        finally:
            for page in created:
                workspace(page, base, "delete")
            browser.close()


if __name__ == "__main__":
    main()
