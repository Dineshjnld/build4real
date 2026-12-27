"""Run the built hosted image against disposable TLS PostgreSQL in Docker."""

from __future__ import annotations

import argparse
import secrets
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import quote


HOST = "build4real-app.onrender.com"
PORT = 10000


def docker(*args: str, timeout: int = 120, check: bool = True) -> str:
    try:
        result = subprocess.run(
            ["docker", *args], capture_output=True, text=True, timeout=timeout
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(f"Docker command could not complete: {type(exc).__name__}.") from None
    if check and result.returncode:
        detail = result.stderr.strip().splitlines()
        message = detail[-1] if detail else "Docker returned an error."
        raise RuntimeError(f"Docker command failed: {message}")
    return result.stdout.strip()


def write_test_postgres_context(directory: Path) -> None:
    dockerfile = b"""FROM postgres:16-alpine
RUN apk add --no-cache openssl
COPY docker-entrypoint-test.sh /usr/local/bin/docker-entrypoint-test.sh
RUN chmod 755 /usr/local/bin/docker-entrypoint-test.sh
ENTRYPOINT [\"/usr/local/bin/docker-entrypoint-test.sh\"]
CMD [\"postgres\", \"-c\", \"ssl=on\", \"-c\", \"ssl_cert_file=/tmp/server.crt\", \"-c\", \"ssl_key_file=/tmp/server.key\"]
"""
    entrypoint = b"""#!/bin/sh
set -eu
if [ \"$(id -u)\" = \"0\" ]; then
  openssl req -x509 -newkey rsa:2048 -days 2 -nodes -subj \"/CN=pg\" -addext \"subjectAltName=DNS:pg,IP:127.0.0.1\" -keyout /tmp/server.key -out /tmp/server.crt
  chmod 600 /tmp/server.key
  chown postgres:postgres /tmp/server.key /tmp/server.crt
fi
exec /usr/local/bin/docker-entrypoint.sh \"$@\"
"""
    (directory / "Dockerfile").write_bytes(dockerfile)
    (directory / "docker-entrypoint-test.sh").write_bytes(entrypoint)


def wait_for_postgres(container: str) -> None:
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        result = docker(
            "exec", container, "pg_isready", "-h", "pg", "-U", "b4r_owner",
            "-d", "build4real", timeout=5, check=False,
        )
        if "accepting connections" in result:
            return
        time.sleep(1)
    raise RuntimeError("Disposable TLS PostgreSQL did not become ready.")


def mapped_port(container: str) -> int:
    mapping = docker("port", container, f"{PORT}/tcp")
    for line in mapping.splitlines():
        host, separator, port = line.rpartition(":")
        if separator and host.rsplit(":", 1)[-1] == "127.0.0.1" and port.isdigit():
            return int(port)
    raise RuntimeError("Docker did not publish the app on loopback.")


def route_status(port: int, path: str) -> int:
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}", headers={"Host": HOST}
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            return response.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except (OSError, TimeoutError) as exc:
        raise RuntimeError(f"HTTP request to {path} failed: {type(exc).__name__}.") from None


def run_smoke(image: str) -> None:
    docker("image", "inspect", image)
    suffix = uuid.uuid4().hex[:12]
    network = f"b4r-smoke-net-{suffix}"
    database = f"b4r-smoke-db-{suffix}"
    app = f"b4r-smoke-app-{suffix}"
    postgres_image = f"b4r-smoke-postgres:{suffix}"
    owner_password = secrets.token_urlsafe(36)
    app_password = secrets.token_urlsafe(36)
    review_password = secrets.token_urlsafe(36)
    feed_password = secrets.token_urlsafe(36)
    network_created = False
    postgres_image_built = False

    try:
        with tempfile.TemporaryDirectory(prefix="b4r-postgres-smoke-") as temp:
            context = Path(temp)
            write_test_postgres_context(context)
            docker("build", "--pull", "-t", postgres_image, str(context), timeout=300)
            postgres_image_built = True

        docker("network", "create", network)
        network_created = True
        docker(
            "run", "--detach", "--name", database, "--network", network,
            "--network-alias", "pg", "-e", "POSTGRES_USER=b4r_owner",
            "-e", f"POSTGRES_PASSWORD={owner_password}", "-e",
            "POSTGRES_DB=build4real", postgres_image, timeout=30,
        )
        wait_for_postgres(database)

        migration_url = (
            "postgresql://b4r_owner:"
            f"{quote(owner_password, safe='')}@pg:5432/build4real?sslmode=require"
        )
        docker(
            "run", "--rm", "--network", network, "--entrypoint", "python3",
            "-e", f"B4R_MIGRATION_DB={migration_url}",
            "-e", f"B4R_APP_DB_PASSWORD={app_password}",
            "-e", f"B4R_REVIEW_DB_PASSWORD={review_password}",
            "-e", f"B4R_FEED_DB_PASSWORD={feed_password}",
            "-e", "HOME=/tmp", image, "provision_db.py", timeout=120,
        )

        app_url = (
            "postgresql://b4r_app:"
            f"{quote(app_password, safe='')}@pg:5432/build4real?sslmode=require"
        )
        docker(
            "run", "--detach", "--name", app, "--network", network,
            "--publish", f"127.0.0.1::{PORT}", "-e", "B4R_RENDER=1",
            "-e", f"RENDER_EXTERNAL_HOSTNAME={HOST}", "-e", f"PORT={PORT}",
            "-e", f"B4R_DB={app_url}", image, timeout=30,
        )
        port = mapped_port(app)

        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            try:
                if route_status(port, "/readyz") == 200:
                    break
            except RuntimeError:
                pass
            time.sleep(1)
        else:
            raise RuntimeError("Render launcher did not become database-ready.")

        for path in ("/", "/api/auth/status", "/assets/agent-floor.js"):
            if route_status(port, path) != 200:
                raise RuntimeError(f"Hosted app route failed: {path}")
        print("Disposable TLS database roles and migrations 0001–0007: passed")
        print("Hosted Docker launcher, TLS connection and restricted-role readiness: passed")
        print("Homepage, auth status and agent-floor asset routes: passed")
    finally:
        for container in (app, database):
            docker("stop", container, timeout=20, check=False)
            docker("rm", container, timeout=20, check=False)
        if network_created:
            docker("network", "rm", network, check=False)
        if postgres_image_built:
            docker("image", "rm", postgres_image, check=False)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", default="build4real-release-check")
    args = parser.parse_args()
    try:
        run_smoke(args.image)
    except RuntimeError as exc:
        print(f"Docker smoke test failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
