"""Apply numbered SQL migrations with psql and a checksum ledger."""
import hashlib
import os
import re
import shutil
import subprocess
from pathlib import Path

MIGRATION_DIR = Path(__file__).with_name("server") / "migrations"
ROLE_PASSWORDS = {
    "b4r_app": "B4R_APP_DB_PASSWORD",
    "b4r_review": "B4R_REVIEW_DB_PASSWORD",
    "b4r_feed": "B4R_FEED_DB_PASSWORD",
}


def _process_environment(database_env, role_passwords):
    keep = ("PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "HOME")
    env = {key: os.environ[key] for key in keep if key in os.environ}
    env.update(database_env)
    env.update(role_passwords)
    env["PGCONNECT_TIMEOUT"] = "10"
    return env


def _migration_files():
    files = sorted(MIGRATION_DIR.glob("*.sql"))
    if not files:
        raise RuntimeError("No database migrations are available.")
    versions = []
    for path in files:
        match = re.fullmatch(r"(\d{4})_[a-z0-9_-]+\.sql", path.name)
        if not match:
            raise RuntimeError("Database migration names must use a four-digit version prefix.")
        versions.append((match.group(1), path))
    if len({version for version, _ in versions}) != len(versions):
        raise RuntimeError("Database migration versions must be unique.")
    if [version for version, _ in versions] != [f"{number:04d}" for number in range(1, len(versions) + 1)]:
        raise RuntimeError("Database migration versions must be contiguous from 0001.")
    return versions


def apply_migrations(database_env, role_passwords=None, *, timeout=60):
    """Create restricted roles and apply pending migrations in one transaction."""
    missing = [name for name in ROLE_PASSWORDS.values() if role_passwords is not None
               and (not isinstance(role_passwords.get(name), str) or len(role_passwords[name]) < 32)]
    if missing:
        raise ValueError("All database role passwords must be provided with at least 32 characters.")
    psql = shutil.which("psql")
    if not psql:
        raise RuntimeError("PostgreSQL client psql is required to apply database migrations.")

    script = [
        "BEGIN;",
        "SET LOCAL lock_timeout='10s';",
        "SET LOCAL search_path=public,pg_catalog;",
    ]
    for role, variable in ROLE_PASSWORDS.items():
        if role_passwords is None:
            script.append(f"""DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='{role}' AND rolcanlogin
   AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Missing or unrestricted database role: {role}'; END IF;
END $$;""")
            continue
        psql_name = role.removeprefix("b4r_")
        psql_var = f"password_{psql_name}"
        script.extend([
            f"\\getenv {psql_var} {variable}",
            f"SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='{role}') AS create_{psql_name} \\gset",
            f"\\if :create_{psql_name}",
            f"CREATE ROLE {role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD :'" + psql_var + "';",
            "\\endif",
        ])

    script.append("""
CREATE TABLE IF NOT EXISTS public.build4real_schema_migrations (
  version text PRIMARY KEY CHECK (version ~ '^[0-9]{4}$'),
  checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  applied_at timestamptz NOT NULL DEFAULT now()
);
""".strip())
    for version, path in _migration_files():
        sql = path.read_text(encoding="utf-8")
        checksum = hashlib.sha256(sql.encode("utf-8")).hexdigest()
        psql_var = f"migration_{version}"
        script.extend([
            f"SELECT EXISTS (SELECT 1 FROM public.build4real_schema_migrations WHERE version='{version}') AS {psql_var}_present \\gset",
            f"\\if :{psql_var}_present",
            "\\else",
            sql,
            f"INSERT INTO public.build4real_schema_migrations(version,checksum) VALUES ('{version}','{checksum}');",
            "\\endif",
            f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.build4real_schema_migrations WHERE version='{version}' AND checksum<>'{checksum}') THEN RAISE EXCEPTION 'Applied migration checksum changed; add a new numbered migration.'; END IF; END $$;",
        ])
    script.append("COMMIT;")

    result = subprocess.run(
        [psql, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
        input="\n".join(script).encode("utf-8"),
        env=_process_environment(database_env, role_passwords or {}),
        capture_output=True,
        timeout=timeout,
    )
    if result.returncode:
        # SQL diagnostics may contain quoted credentials or private row data.
        raise RuntimeError(
            f"Postgres migration failed (psql exit {result.returncode}). "
            "Check connectivity, role privileges and the migration ledger."
        )
    return [version for version, _ in _migration_files()]
