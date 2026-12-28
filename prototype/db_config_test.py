import unittest
from unittest.mock import patch
import os
import tempfile
from pathlib import Path

from db_connection import libpq_environment, tls_database_url
from db_migrations import _migration_files, _process_environment
from db_migrations import apply_migrations
from devdb import write_secret


class DatabaseConfigurationTests(unittest.TestCase):
    def test_urls_require_tls_and_add_require_when_missing(self):
        url = tls_database_url("postgresql://app:p%40ss@db.example:5432/build4real")
        self.assertIn("sslmode=require", url)
        self.assertNotIn("p@ss", url)
        self.assertEqual(tls_database_url(url), url)

    def test_plaintext_tls_downgrade_and_malformed_urls_are_rejected(self):
        for url in (
            "postgresql://app:secret@db.example/build4real?sslmode=disable",
            "postgresql://app:secret@db.example/build4real?sslmode=prefer",
            "postgresql://app:secret@db.example/build4real?sslmode=require&sslmode=verify-full",
            "postgresql://app@db.example/build4real",
            "sqlite:///tmp/db",
        ):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    tls_database_url(url)

    def test_libpq_environment_decodes_credentials_without_argv(self):
        env = libpq_environment("postgres://feed:p%40ss@db.example:5544/catalog?sslmode=verify-full")
        self.assertEqual(env["PGUSER"], "feed")
        self.assertEqual(env["PGPASSWORD"], "p@ss")
        self.assertEqual(env["PGDATABASE"], "catalog")
        self.assertEqual(env["PGSSLMODE"], "verify-full")
        self.assertNotIn("postgres://", " ".join(env.values()))

    def test_migration_history_has_ordered_unique_versions(self):
        files = _migration_files()
        self.assertEqual([version for version, _ in files], ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008","0009"])

    def test_web_authn_state_is_stored_server_side_with_a_hashed_lookup_key(self):
        migration = next(path for version, path in _migration_files() if version == "0003")
        sql = migration.read_text(encoding="utf-8")
        self.assertIn("flow_hash bytea PRIMARY KEY", sql)
        self.assertIn("state jsonb NOT NULL", sql)
        self.assertIn("octet_length(state::text)<=65536", sql)
        self.assertIn("REVOKE ALL ON auth_flows FROM PUBLIC", sql)
        self.assertIn("GRANT SELECT,INSERT,DELETE ON auth_flows TO b4r_app", sql)

    def test_account_bound_auth_flows_cascade_on_profile_deletion(self):
        files = _migration_files()
        migration = next(path for version, path in files if version == "0006")
        sql = migration.read_text(encoding="utf-8")
        auth = (migration.parents[1] / "src" / "auth.rs").read_text(encoding="utf-8")
        self.assertIn("owner_id uuid REFERENCES people(id) ON DELETE CASCADE", sql)
        self.assertIn("INSERT INTO auth_flows(flow_hash,state,expires,owner_id)", auth)
        self.assertIn("Flow::Register(session, _, _) | Flow::Verify(Some(session), _)", auth)
        self.assertIn("Some(session.owner.clone())", auth)
        self.assertIn("Flow::Verify(None, _) => None", auth)
        self.assertIn(".bind(flow_owner)", auth)

    def test_github_preview_budget_is_shared_and_app_scoped(self):
        migration = next(path for version, path in _migration_files() if version == "0004")
        sql = migration.read_text(encoding="utf-8")
        self.assertIn("owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE", sql)
        self.assertIn("REVOKE ALL ON github_preview_attempts FROM PUBLIC", sql)
        self.assertIn("GRANT SELECT,DELETE ON github_preview_attempts TO b4r_app", sql)
        self.assertIn("GRANT INSERT(owner_id) ON github_preview_attempts TO b4r_app", sql)

    def test_passkey_start_budget_is_shared_and_app_scoped(self):
        migration = next(path for version, path in _migration_files() if version == "0005")
        sql = migration.read_text(encoding="utf-8")
        auth = (migration.parents[1] / "src" / "auth.rs").read_text(encoding="utf-8")
        service = (migration.parents[1] / "src" / "service.rs").read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS auth_start_attempts", sql)
        self.assertIn("REVOKE ALL ON auth_start_attempts FROM PUBLIC", sql)
        self.assertIn("GRANT SELECT,INSERT,DELETE ON auth_start_attempts TO b4r_app", sql)
        self.assertIn("build4real:auth-start-capacity", auth)
        self.assertIn("attempts >= 60", auth)
        self.assertIn("has_table_privilege('auth_start_attempts','DELETE')", service)

    def test_psql_child_environment_does_not_inherit_connection_urls(self):
        env = _process_environment(
            {"PGHOST": "db.example", "PGPASSWORD": "admin-secret"},
            {"B4R_APP_DB_PASSWORD": "a" * 32},
        )
        self.assertEqual(env["PGPASSWORD"], "admin-secret")
        self.assertEqual(env["B4R_APP_DB_PASSWORD"], "a" * 32)
        self.assertNotIn("B4R_DB", env)
        self.assertNotIn("B4R_MIGRATION_DB", env)

    def test_local_secret_creation_is_exclusive_and_private_on_posix(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "provider.env"
            write_secret(path, "OPENAI_API_KEY=sample")
            with self.assertRaises(FileExistsError):
                write_secret(path, "OPENAI_API_KEY=replacement")
            self.assertEqual(path.read_text(), "OPENAI_API_KEY=sample")
            if os.name != "nt":
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_migration_failure_redacts_passwords_and_connection_url(self):
        class Result:
            returncode = 1
            stderr = b"url=postgresql://admin:db-secret@db.example/app private-row " + b"role-secret0" * 4

        with patch("db_migrations.shutil.which", return_value="psql"), \
             patch("db_migrations.subprocess.run", return_value=Result()):
            with self.assertRaises(RuntimeError) as error:
                apply_migrations(
                    {"PGPASSWORD": "db-secret", "B4R_MIGRATION_DB": "postgresql://admin:db-secret@db.example/app"},
                    {name: ("role-secret" + str(index)) * 4 for index, name in enumerate((
                        "B4R_APP_DB_PASSWORD", "B4R_REVIEW_DB_PASSWORD", "B4R_FEED_DB_PASSWORD"))},
                )
        message = str(error.exception)
        self.assertNotIn("db-secret", message)
        self.assertNotIn("role-secret0", message)
        self.assertNotIn("private-row", message)
        self.assertNotIn("db.example", message)
        self.assertIn("psql exit 1", message)
        self.assertNotIn("postgresql://", message)


if __name__ == "__main__":
    unittest.main()
