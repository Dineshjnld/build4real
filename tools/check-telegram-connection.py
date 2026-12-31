"""Check the hosted Telegram Connections view using a disposable web account."""

import argparse
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish-temporary-test-on-render", action="store_true", required=True)
    parser.parse_args()
    origin = "https://build4real-app.onrender.com"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        status_url = origin + "/api/telegram/status"
        workspace_url = origin + "/api/workspace"
        assert page.request.get(status_url).status in (401, 403)
        create = page.request.post(
            workspace_url,
            headers={"Origin": origin},
            data={"op": "start", "confirm": True, "adult": True, "consent": True,
                  "alias": "QA Connection " + uuid4().hex[:8]},
        )
        assert create.ok, create.status
        try:
            page.goto(origin + "/#agent/connections", wait_until="domcontentloaded")
            status = page.request.get(status_url)
            assert status.ok, status.status
            data = status.json()
            assert data["connected"] is False and data["pending"] is False
            assert data["url"] is None
            assert isinstance(data["team_updates_available"], bool)
            state = page.locator(".connection-heading [role=status]")
            expect(state).to_have_text("Disconnected" if data["enabled"] else "Unavailable")
            notice = page.get_by_text("New team messages are available", exact=False)
            expect(notice).to_have_count(int(data["enabled"] and not data["team_updates_available"]))
            print("Connections verified. Telegram enabled:", data["enabled"],
                  "Team updates enabled:", data["team_updates_available"])
        finally:
            delete = page.request.post(workspace_url, headers={"Origin": origin},
                                       data={"op": "delete", "confirm": True})
            assert delete.ok, delete.status
            assert page.request.get(status_url).status in (401, 403)
        browser.close()


if __name__ == "__main__":
    main()
