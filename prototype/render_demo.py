"""Hosted app launcher: external TLS Postgres only; local dev stays in run_local.py."""
import os
import re
import subprocess

from db_connection import tls_database_url


def hosted_host():
    if os.environ.get("K_SERVICE"):
        host = os.environ.get("B4R_PUBLIC_HOST", "")
        if not re.fullmatch(re.escape(os.environ["K_SERVICE"]) + r"-[0-9]+\.[a-z0-9-]+\.run\.app", host):
            raise RuntimeError("Set B4R_PUBLIC_HOST to the deterministic hosted service hostname.")
        return host
    host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "")
    if os.environ.get("B4R_SELF_HOST"):
        name = os.environ["B4R_SELF_HOST"]
        label = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
        if (host or os.environ.get("B4R_RENDER") != "1" or len(name) > 253
                or not re.fullmatch(rf"(?:{label}\.)+[a-z]{{2,63}}", name)):
            raise RuntimeError("Set one canonical DNS hostname for self-hosting.")
        return name
    if os.environ.get("B4R_RENDER") != "1" or not host.endswith(".onrender.com"):
        raise RuntimeError("Run only in the configured Render app service.")
    return host


def main():
    host = hosted_host()
    database_url = os.environ.get("B4R_DB") or os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError("Configure B4R_DB with the restricted external Postgres role.")
    database_url = tls_database_url(database_url)

    # The feed worker has a separate login and can write only referral_catalog.
    # If it is not configured, keep serving the last imported catalog.
    if os.environ.get("B4R_FEED_DB"):
        try:
            from referral_catalog import update
            update()
        except (OSError, RuntimeError, subprocess.TimeoutExpired, ValueError):
            print("Referral catalog refresh failed; existing data was retained.", flush=True)
    else:
        print("Referral catalog refresh skipped; B4R_FEED_DB is not configured.", flush=True)

    env = {
        key: os.environ[key]
        for key in ("PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "PORT", "B4R_RENDER", "K_SERVICE")
        if key in os.environ
    }
    env["B4R_DB"] = database_url
    for key in ("TELEGRAM_ENABLED", "TELEGRAM_MANAGER_BOT_TOKEN", "TELEGRAM_MANAGER_BOT_USERNAME",
                "TELEGRAM_TOKEN_ENCRYPTION_KEY", "TELEGRAM_WEBHOOK_SECRET", "TELEGRAM_PUBLIC_BASE_URL"):
        if key in os.environ:
            env[key] = os.environ[key]
    env["RENDER_EXTERNAL_HOSTNAME"] = host
    if os.environ.get("B4R_SELF_HOST") == host:
        env["B4R_SELF_HOST"] = host
    # No account database credential is inherited by the public feed reader.
    if os.environ.get("B4R_RENDER")=="1":
        worker_env={k:os.environ[k] for k in ("PATH","B4R_FEED_DB","PYTHONDONTWRITEBYTECODE") if k in os.environ}
        subprocess.Popen(["python3","hosted_jobs.py"],env=worker_env)
    os.execvpe("/usr/local/bin/build4real", ["/usr/local/bin/build4real"], env)


if __name__ == "__main__":
    main()
