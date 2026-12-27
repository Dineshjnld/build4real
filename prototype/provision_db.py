"""One-time privileged bootstrap for an external Postgres database."""
import os
import subprocess

from db_connection import libpq_environment
from db_migrations import apply_migrations, ROLE_PASSWORDS


def main():
    migration_url = os.environ.get("B4R_MIGRATION_DB")
    if not migration_url:
        raise SystemExit("Set B4R_MIGRATION_DB to the database-owner URL for this one-time bootstrap.")
    try:
        database_env = libpq_environment(migration_url)
        role_passwords = {name: os.environ.get(name, "") for name in ROLE_PASSWORDS.values()}
        applied = apply_migrations(database_env, role_passwords)
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
    print("Postgres roles and schema are ready. Migration versions checked: " + ", ".join(applied))
    print("No sample profiles or project records were created.")


if __name__ == "__main__":
    main()
