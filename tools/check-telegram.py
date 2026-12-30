"""Read-only Telegram preflight. No chat, token, URL or pending update is printed."""
import http.client
import json
import os
import re
import sys
from urllib.parse import urlsplit


def check(env, call):
    token = env.get("TELEGRAM_MANAGER_BOT_TOKEN", "")
    name = env.get("TELEGRAM_MANAGER_BOT_USERNAME", "")
    origin = env.get("TELEGRAM_PUBLIC_BASE_URL", "")
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]{20,}", token) or not name:
        raise ValueError("manager settings")
    url = urlsplit(origin)
    if not url.hostname or origin != "https://" + url.hostname:
        raise ValueError("origin")
    me = call(token, "getMe")
    if (me.get("is_bot") is not True or str(me.get("id")) != token.split(":")[0]
            or me.get("username", "").lower() != name.lower()):
        raise ValueError("identity")
    hook = call(token, "getWebhookInfo")
    return {
        "identity_verified": True,
        "managed_available": me.get("can_manage_bots") is True,
        "webhook_matches": hook.get("url") == origin + "/api/telegram/webhook/manager",
        "delivery_error_reported": bool(hook.get("last_error_date")),
        "pending_updates": hook.get("pending_update_count"),
    }


def request(token, method):
    conn = http.client.HTTPSConnection("api.telegram.org", timeout=8)
    try:
        conn.request("POST", f"/bot{token}/{method}", body=b"")
        res = conn.getresponse()
        if res.status != 200:
            raise ValueError("API unavailable")
        body = json.loads(res.read(65536))
        if body.get("ok") is not True:
            raise ValueError("API denied")
        return body["result"]
    finally:
        conn.close()


if __name__ == "__main__":
    try:
        status = check(os.environ, request)
    except Exception:
        sys.exit("Could not verify bot. Check the manager settings, HTTPS origin and Telegram connectivity.")
    print(json.dumps(status, indent=2))
    sys.exit(0 if status["webhook_matches"] else 2)
