import runpy
import secrets
from pathlib import Path
from unittest import TestCase, main

check = runpy.run_path(str(Path(__file__).with_name("check-telegram.py")))["check"]


class PreflightTests(TestCase):
    def setUp(self):
        self.env = dict(TELEGRAM_MANAGER_BOT_TOKEN="42:" + secrets.token_hex(16),
                        TELEGRAM_MANAGER_BOT_USERNAME="DemoBot",
                        TELEGRAM_PUBLIC_BASE_URL="https://example.org")

    def test_capabilities_and_webhook(self):
        for capability in (True, False):
            for match in (True, False):
                calls = []

                def api(token, method):
                    calls.append(method)
                    if method == "getMe":
                        return dict(is_bot=True, id=42, username="demobot", can_manage_bots=capability)
                    return dict(url="https://example.org/api/telegram/webhook/manager" if match else "",
                                pending_update_count=0)

                result = check(self.env, api)
                self.assertEqual(result["managed_available"], capability)
                self.assertEqual(result["webhook_matches"], match)
                self.assertEqual(calls, ["getMe", "getWebhookInfo"])

    def test_wrong_identity(self):
        with self.assertRaises(ValueError):
            check(self.env, lambda *_: dict(is_bot=True, id=16, username="OtherBot"))


if __name__ == "__main__":
    main()
