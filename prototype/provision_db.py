"""Apply Postgres migrations from a trusted operator environment."""
import argparse
import os
import subprocess

from db_connection import libpq_environment
from db_migrations import apply_migrations, ROLE_PASSWORDS


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--existing-roles", action="store_true",
                        help="Apply pending migrations without creating roles or reading role passwords.")
    args = parser.parse_args()
    migration_url = os.environ.get("B4R_MIGRATION_DB")
    if not migration_url:
        raise SystemExit("Set B4R_MIGRATION_DB to the database-owner URL for this one-time bootstrap.")
    try:
        database_env = libpq_environment(migration_url)
        role_passwords = None if args.existing_roles else {
            name: os.environ.get(name, "") for name in ROLE_PASSWORDS.values()
        }
        applied = apply_migrations(database_env, role_passwords)
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
    print("Postgres roles and schema are ready. Migration versions checked: " + ", ".join(applied))
    print("No sample profiles or project records were created.")


if __name__ == "__main__":
    main()
