"""Exercise the Postgres migrations in an isolated temporary cluster.

Requires PostgreSQL initdb, pg_ctl and psql on PATH. The cluster is created
under the system temporary directory and removed after the run.
"""
import os
import re
import secrets
import shutil
import socket
import subprocess
import tempfile
import sys
import time
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from db_migrations import apply_migrations


ROOT = Path(__file__).resolve().parents[1]


def check_http(binary, connection, child_env, passwords):
    db = f"postgres://b4r_app:{passwords['B4R_APP_DB_PASSWORD']}@127.0.0.1:{connection['PGPORT']}/postgres"
    servers = []
    try:
        for _ in range(2):
            servers.append(start_http(binary, child_env, db))
        # Preserve Python's per-user package location without passing provider settings.
        env = dict(child_env, B4R_PORT=str(servers[0][1]), B4R_PEER_PORT=str(servers[1][1]))
        env.update({k: os.environ[k] for k in ("APPDATA", "USERPROFILE", "HOME") if k in os.environ})
        subprocess.run([sys.executable, "referrals_check.py"], cwd=ROOT / "prototype",
                       env=env, check=True, timeout=90)
    finally:
        for server, _ in reversed(servers):
            server.terminate()
            server.wait(timeout=10)


def start_http(binary, child_env, db):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    env = dict(child_env, B4R_PORT=str(port))
    for attempt in range(31):
        try:
            server = subprocess.Popen([str(binary)], cwd=ROOT / "prototype", env=dict(env, B4R_DB=db))
            break
        except PermissionError as exc:
            if getattr(exc, "winerror", None) != 32 or attempt == 30:
                raise
            time.sleep(1)
    try:
        for _ in range(100):
            if server.poll() is not None:
                raise RuntimeError("Test server exited during startup.")
            try:
                with urlopen(f"http://127.0.0.1:{port}/readyz", timeout=1) as response:
                    if response.status == 200:
                        break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError("Test server did not become ready.")
        return server, port
    except BaseException:
        server.terminate()
        server.wait(timeout=10)
        raise


def main():
    if "--http" in sys.argv:
        subprocess.run(["cargo", "build", "--locked", "--example", "http_fixture"],
                       cwd=ROOT / "prototype/server", check=True)
    initdb, pg_ctl, psql = (shutil.which(name) for name in ("initdb", "pg_ctl", "psql"))
    if not all((initdb, pg_ctl, psql)):
        raise SystemExit("PostgreSQL initdb, pg_ctl and psql must be on PATH.")

    base = Path(tempfile.mkdtemp(prefix="build4real-db-check-"))
    data = base / "data"
    log = base / "postgres.log"
    started = False
    try:
        subprocess.run(
            [initdb, "--no-sync", "-D", str(data), "-A", "trust", "-U", "postgres"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            timeout=180,
        )
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        subprocess.run(
            [pg_ctl, "-D", str(data), "-l", str(log), "-o", f"-h 127.0.0.1 -p {port}", "-w", "start"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=60,
        )
        started = True
        print("Temporary PostgreSQL cluster started.", flush=True)

        connection = {"PGHOST": "127.0.0.1", "PGPORT": str(port), "PGUSER": "postgres", "PGDATABASE": "postgres"}
        child_env = {
            key: os.environ[key]
            for key in ("PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP")
            if key in os.environ
        }
        child_env.update(connection)
        passwords = {
            "B4R_APP_DB_PASSWORD": secrets.token_urlsafe(32),
            "B4R_REVIEW_DB_PASSWORD": secrets.token_urlsafe(32),
            "B4R_FEED_DB_PASSWORD": secrets.token_urlsafe(32),
        }
        expected = [f"{n:04}" for n in range(1, 13)]
        first = apply_migrations(connection, passwords)
        second = apply_migrations(connection, passwords)
        if first != expected or second != expected:
            raise AssertionError("Migration sequence was not complete and repeatable.")
        print("Migrations 0001-0012 applied twice.", flush=True)
        if "--http" in sys.argv:
            target = Path(os.environ.get("CARGO_TARGET_DIR", ROOT / "prototype/server/target"))
            binary = target / "debug/examples" / ("http_fixture.exe" if os.name == "nt" else "http_fixture")
            check_http(binary, connection, child_env, passwords)
        if "--telegram" in sys.argv:
            db = f"postgres://b4r_app:{passwords['B4R_APP_DB_PASSWORD']}@127.0.0.1:{port}/postgres"
            subprocess.run(["cargo", "test", "--locked", "--bin", "build4real",
                            "two_managed_bots", "--", "--ignored"], check=True,
                           cwd=ROOT / "prototype/server", env=dict(os.environ, B4R_FIXTURE_DB=db))

        def query(sql, user="postgres", *, succeeds=True):
            result = subprocess.run(
                [psql, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-U", user, "-d", "postgres"],
                input=sql.encode("utf-8"),
                env=child_env,
                capture_output=True,
                timeout=20,
            )
            if (result.returncode == 0) != succeeds:
                detail = result.stderr.decode("utf-8", "replace")[:400]
                raise AssertionError("Disposable database query had an unexpected result: " + detail)
            return result.stdout.decode("utf-8", "replace").strip()

        service_source = (ROOT / "prototype/server/src/service.rs").read_text(encoding="utf-8")
        match = re.search(r"let restricted = sqlx::query_scalar::<_, bool>\(r#\"(.*?)\"#\)", service_source, re.S)
        if not match or query(match.group(1), "b4r_app") != "t":
            raise AssertionError("Exact application startup privilege check failed.")

        probe = re.search(r'let probe = sqlx::query_scalar::<_, bool>\(\s*"([^"]+)"', service_source)
        if not probe or query(probe[1], "b4r_app") != "t" or query(probe[1], "b4r_feed") != "f":
            raise AssertionError("Readiness must require the application role.")

        owner_ids = []
        for index in range(6):
            token_hash = secrets.token_bytes(32).hex()
            owner_ids.append(query(
                f"INSERT INTO people(alias,session_hash,notice) VALUES ('dbcheck{index}',decode('{token_hash}','hex'),'demo-v2') RETURNING id",
                "b4r_app",
            ))

        start_attempts = []
        for _ in range(61):
            start_attempts.extend((
                "BEGIN;",
                "SELECT pg_advisory_xact_lock(hashtext('build4real:auth-start-capacity'));",
                "DELETE FROM auth_start_attempts WHERE created<=now()-interval '1 minute';",
                "INSERT INTO auth_start_attempts(created) "
                "SELECT now() WHERE (SELECT count(*) FROM auth_start_attempts "
                "WHERE created>now()-interval '1 minute')<60 RETURNING true;",
                "COMMIT;",
            ))
        start_output = query("\n".join(start_attempts), "b4r_app")
        start_accepted = [line for line in start_output.splitlines() if line == "t"]
        start_count = query("SELECT count(*) FROM auth_start_attempts", "b4r_app")
        if len(start_accepted) != 60 or start_count != "60":
            raise AssertionError("Shared passkey-start quota did not cap at 60 per minute.")
        print("Passkey-start quota capped at 60.", flush=True)

        flow_hash = query("SELECT encode(sha256(convert_to('dbcheck-flow','UTF8')),'hex')")
        query(
            f"INSERT INTO auth_flows(flow_hash,state,expires) VALUES (decode('{flow_hash}','hex'),'{{}}'::jsonb,now()+interval '120 seconds')",
            "b4r_app",
        )
        consumed = query(
            f"DELETE FROM auth_flows WHERE flow_hash=decode('{flow_hash}','hex') AND expires>now() RETURNING state",
            "b4r_app",
        )
        replay = query(
            f"DELETE FROM auth_flows WHERE flow_hash=decode('{flow_hash}','hex') AND expires>now() RETURNING state",
            "b4r_app",
        )
        if consumed != "{}" or replay:
            raise AssertionError("WebAuthn flow was not single-use.")
        query(
            "INSERT INTO auth_flows(flow_hash,state,expires) VALUES "
            "(sha256(convert_to('oversize','UTF8')),jsonb_build_object('payload',repeat('x',65537)),now()+interval '120 seconds')",
            "b4r_app",
            succeeds=False,
        )

        skills_source = (ROOT / "prototype/server/src/skills.rs").read_text(encoding="utf-8")
        insert_match = re.search(
            r'INSERT INTO github_preview_attempts\(owner_id\).*?RETURNING true', skills_source, re.S
        )
        if not insert_match:
            raise AssertionError("GitHub quota insert SQL was not found.")
        quota_sql = insert_match.group(0)
        lock_sql = "SELECT pg_advisory_xact_lock(hashtext('build4real:github-preview-capacity'))"
        attempts = [owner_ids[i] for i, count in enumerate((10, 10, 10, 10, 5)) for _ in range(count)]
        attempts.append(owner_ids[5])
        script = []
        for owner_id in attempts:
            insert = quota_sql.replace("$1::uuid", f"'{owner_id}'::uuid")
            script.extend(("BEGIN;", lock_sql + ";", insert + ";", "COMMIT;"))
        quota_out = query("\n".join(script), "b4r_app")
        accepted = [line for line in quota_out.splitlines() if line == "t"]
        count = query("SELECT count(*) FROM github_preview_attempts", "b4r_app")
        owner_count = query(
            f"SELECT count(*) FROM github_preview_attempts WHERE owner_id='{owner_ids[0]}'::uuid", "b4r_app"
        )
        if len(accepted) != 45 or count != "45" or owner_count != "10":
            raise AssertionError("Shared GitHub per-owner/global quotas did not cap at 10/45.")

        owner, peer = owner_ids[0], owner_ids[1]
        key_id = query(
            "INSERT INTO account_passkeys(owner_id,credential_id,passkey,label) "
            f"VALUES ('{owner}'::uuid,decode('{secrets.token_bytes(32).hex()}','hex'),'{{}}','dbcheck key') RETURNING id",
            "postgres",
        )
        query(
            "INSERT INTO account_sessions(owner_id,session_hash,key_id,device,expires) "
            f"VALUES ('{owner}'::uuid,decode('{secrets.token_bytes(32).hex()}','hex'),'{key_id}'::uuid,'dbcheck browser',now()+interval '1 day')",
            "postgres",
        )
        owned_project = query(
            "INSERT INTO projects(owner_id,name,brief,first_task,skill,minutes,done,stage) "
            f"VALUES ('{owner}'::uuid,'Owned project','demo','first task','Python',30,'done','active') RETURNING id",
            "postgres",
        )
        member_project = query(
            "INSERT INTO projects(owner_id,name,brief,first_task,skill,minutes,done,stage) "
            f"VALUES ('{peer}'::uuid,'Peer project','demo','first task','Python',30,'done','active') RETURNING id",
            "postgres",
        )
        query(
            "INSERT INTO requests(project_id,applicant,note,state) VALUES "
            f"('{owned_project}'::uuid,'{peer}'::uuid,'peer request','accepted'),"
            f"('{member_project}'::uuid,'{owner}'::uuid,'owner request','accepted')",
            "postgres",
        )
        query(
            "INSERT INTO updates(project_id,author_id,note) VALUES "
            f"('{owned_project}'::uuid,'{owner}'::uuid,'owned project note'),"
            f"('{member_project}'::uuid,'{owner}'::uuid,'member project note')",
            "postgres",
        )
        query(
            "INSERT INTO receipts(recipient,project_id,event) VALUES "
            f"('{owner}'::uuid,'{member_project}'::uuid,'dbcheck')",
            "postgres",
        )
        query(
            "INSERT INTO startups(owner_id,name,city,careers) "
            f"VALUES ('{owner}'::uuid,'dbcheck startup','Hyderabad','https://example.test/careers')",
            "postgres",
        )
        query(
            "INSERT INTO opportunities(owner_id,name,city,category,organizer,url,deadline) "
            f"VALUES ('{owner}'::uuid,'dbcheck event','Hyderabad','Meetup','dbcheck','https://example.test/event',now()+interval '1 day')",
            "postgres",
        )
        query(
            "INSERT INTO agent_preferences(owner_id,interest,years,skill,project) VALUES "
            f"('{owner}'::uuid,'test',2,'Python','project'),('{peer}'::uuid,'test',2,'Python','project')",
            "postgres",
        )
        offer_id = query(
            "INSERT INTO referral_offers(provider,job,skill,minimum) "
            f"VALUES ('{owner}'::uuid,'dbcheck role','Python',0) RETURNING id",
            "postgres",
        )
        thread_id = query(
            "INSERT INTO referral_threads(offer,seeker) "
            f"VALUES ('{offer_id}'::uuid,'{peer}'::uuid) RETURNING id",
            "postgres",
        )
        note_sql = (ROOT / "prototype/server/src/send_referral_note.sql").read_text(encoding="utf8")
        key = "11111111-2222-4333-8444-555555555555"

        def send_note(author=owner, body="sample"):
            return query(
                f"BEGIN; SELECT 1 FROM people WHERE id='{author}' FOR NO KEY UPDATE;"
                f"PREPARE send(text,text,text,text) AS {note_sql};"
                f"EXECUTE send('{author}','{thread_id}','{body}','{key}'); COMMIT;",
                "b4r_app",
            ).splitlines()[1:]

        assert send_note() == []
        def relay_events(recipient):
            return query(
                f"SELECT event_type || '/' || approval::text || '/' || delivery FROM agent_events "
                f"WHERE session_id='{thread_id}' AND recipient='{recipient}' ORDER BY sequence",
                "b4r_app",
            ).splitlines()

        assert relay_events(owner) == ["approval.requested/true/off"]
        assert relay_events(peer) == ["approval.requested/false/off"]
        assert relay_events(owner_ids[2]) == []
        query(f"UPDATE referral_threads SET provider_ok=true WHERE id='{thread_id}'")
        assert relay_events(peer)[-1] == "approval.granted/true/off"
        assert send_note() == []
        query(f"UPDATE referral_threads SET seeker_ok=true WHERE id='{thread_id}'")
        query(f"UPDATE referral_threads SET seeker_ok=true WHERE id='{thread_id}'")
        for recipient in [owner, peer]:
            assert len(relay_events(recipient)) == 3
            assert relay_events(recipient)[-1] == "collaboration.accepted/false/off"
        with ThreadPoolExecutor(max_workers=4) as pool:
            assert list(pool.map(send_note, [owner]*4)) == [[thread_id]]*4
        assert send_note(body="different") == []
        assert send_note(owner_ids[2]) == []
        assert send_note(peer) == [thread_id]
        assert query(f"SELECT count(*) FROM referral_notes WHERE thread='{thread_id}'") == "2"
        assert relay_events(peer)[-2:] == ["agent.message.sent/false/off"] * 2
        query(f"UPDATE referral_threads SET seeker_ok=false WHERE id='{thread_id}'")
        assert relay_events(owner)[-1] == "approval.rejected/false/off"
        print("Referral event routing, approval ordering, consent withdrawal and replay checks passed.", flush=True)
        assert send_note() == []
        print("Referral note retries, payload binding, consent and independent authors passed.", flush=True)
        query(
            "INSERT INTO referral_notes(thread,author,body) "
            f"VALUES ('{thread_id}'::uuid,'{owner}'::uuid,'dbcheck note')",
            "postgres",
        )
        query(
            "INSERT INTO referral_progress(thread,owner_id,stage) "
            f"VALUES ('{thread_id}'::uuid,'{owner}'::uuid,'Referred')",
            "postgres",
        )
        query(
            "INSERT INTO skill_projects(owner_id,skill,years,project,source) "
            f"VALUES ('{owner}'::uuid,'Rust',1,'demo project','project')",
            "postgres",
        )
        query(
            "INSERT INTO referral_blocks(owner_id,peer,job) "
            f"VALUES ('{owner}'::uuid,'{peer}'::uuid,'dbcheck role')",
            "postgres",
        )
        query(
            "INSERT INTO referral_reports(reporter,subject,job,reason,detail) "
            f"VALUES ('{owner}'::uuid,'{peer}'::uuid,'dbcheck role','Other','test deletion')",
            "postgres",
        )
        query(
            "INSERT INTO scout_schedules(owner_id,tool,hours) "
            f"VALUES ('{owner}'::uuid,'jobs',1)",
            "postgres",
        )
        query(
            "INSERT INTO scout_hits(owner_id,tool,item) "
            f"VALUES ('{owner}'::uuid,'jobs','dbcheck item')",
            "postgres",
        )
        query(
            "INSERT INTO studio_settings(owner_id,graph) "
            f"VALUES ('{owner}'::uuid,'{{}}'::jsonb)",
            "postgres",
        )
        query(
            "INSERT INTO auth_flows(flow_hash,state,expires,owner_id) "
            "VALUES (sha256(convert_to('dbcheck-owner-flow','UTF8')),'{}'::jsonb,"
            f"now()+interval '120 seconds','{owner}'::uuid)",
            "b4r_app",
        )
        query(
            "INSERT INTO auth_flows(flow_hash,state,expires,owner_id) "
            "VALUES (sha256(convert_to('dbcheck-login-flow','UTF8')),'{}'::jsonb,"
            "now()+interval '120 seconds',NULL)",
            "b4r_app",
        )

        if "--restore" in sys.argv:
            from time import perf_counter

            pg_dump, pg_restore = (shutil.which(name) for name in ("pg_dump", "pg_restore"))
            if not all((pg_dump, pg_restore)):
                raise SystemExit("The restore drill requires pg_dump and pg_restore on PATH.")
            archive = base / "restore-drill.dump"
            snapshot = """
              SELECT jsonb_build_object(
                'referrals',(SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM referral_threads t),
                'messages',(SELECT jsonb_agg(to_jsonb(n) ORDER BY thread,created,author,body) FROM referral_notes n),
                'projects',(SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM projects p),
                'applications',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM requests r),
                'updates',(SELECT jsonb_agg(to_jsonb(u) ORDER BY id) FROM updates u),
                'events',(SELECT jsonb_agg(to_jsonb(e) ORDER BY sequence) FROM agent_events e))
            """
            before = query(snapshot)
            started_backup = perf_counter()
            subprocess.run([pg_dump, "--format=custom", "--file", str(archive), "postgres"],
                           env=child_env, check=True, timeout=60)
            backup_seconds = perf_counter() - started_backup
            query("CREATE DATABASE b4r_restore_drill TEMPLATE template0")
            restore_env = dict(child_env, PGDATABASE="b4r_restore_drill")
            started_restore = perf_counter()
            subprocess.run([pg_restore, "--exit-on-error", "--single-transaction",
                            "--dbname", "b4r_restore_drill", str(archive)],
                           env=restore_env, check=True, timeout=60)
            restored = subprocess.check_output(
                [psql, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", snapshot],
                env=dict(restore_env, PGUSER="b4r_app", PGPASSWORD=passwords["B4R_APP_DB_PASSWORD"]),
                timeout=30, text=True,
            ).strip()
            assert restored == before, "Restored collaboration records differ from the source"
            print(f"Restore drill passed in {perf_counter()-started_restore:.2f}s; "
                  f"backup {backup_seconds:.2f}s, {archive.stat().st_size} bytes.", flush=True)

        api_source = (ROOT / "prototype/server/src/api.rs").read_text(encoding="utf-8")
        reopen_match = re.search(
            r'sqlx::query\("(UPDATE projects SET stage=.*?)"\)\s*\.bind\(&who\)', api_source, re.S
        )
        delete_match = re.search(
            r'sqlx::query\("(DELETE FROM people WHERE id=\$1::uuid)"\)\s*\.bind\(&who\)', api_source
        )
        if not reopen_match or not delete_match:
            raise AssertionError("Account deletion SQL was not found in the Rust action handler.")
        reopen_sql = reopen_match.group(1).replace("$1::uuid", f"'{owner}'::uuid")
        delete_sql = delete_match.group(1).replace("$1::uuid", f"'{owner}'::uuid")
        query(reopen_sql, "b4r_app")
        query(delete_sql, "b4r_app")
        residual = query(
            "SELECT "
            f"(SELECT count(*) FROM people WHERE id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM account_passkeys WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM account_sessions WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM projects WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM requests WHERE applicant='{owner}'::uuid OR project_id='{owned_project}'::uuid)+"
            f"(SELECT count(*) FROM updates WHERE author_id='{owner}'::uuid OR project_id='{owned_project}'::uuid)+"
            f"(SELECT count(*) FROM receipts WHERE recipient='{owner}'::uuid OR project_id='{member_project}'::uuid)+"
            f"(SELECT count(*) FROM startups WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM opportunities WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM agent_preferences WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM referral_offers WHERE provider='{owner}'::uuid)+"
            f"(SELECT count(*) FROM referral_threads WHERE offer='{offer_id}'::uuid)+"
            f"(SELECT count(*) FROM agent_events WHERE session_id='{thread_id}'::uuid)+"
            f"(SELECT count(*) FROM referral_notes WHERE author='{owner}'::uuid OR thread='{thread_id}'::uuid)+"
            f"(SELECT count(*) FROM referral_progress WHERE owner_id='{owner}'::uuid OR thread='{thread_id}'::uuid)+"
            f"(SELECT count(*) FROM skill_projects WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM referral_blocks WHERE owner_id='{owner}'::uuid OR peer='{owner}'::uuid)+"
            f"(SELECT count(*) FROM referral_reports WHERE reporter='{owner}'::uuid OR subject='{owner}'::uuid)+"
            f"(SELECT count(*) FROM scout_schedules WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM scout_hits WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM studio_settings WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM auth_flows WHERE owner_id='{owner}'::uuid)+"
            f"(SELECT count(*) FROM github_preview_attempts WHERE owner_id='{owner}'::uuid)",
            "postgres",
        )
        peer_project = query(
            f"SELECT stage FROM projects WHERE id='{member_project}'::uuid", "postgres"
        )
        peer_updates = query(
            f"SELECT count(*) FROM updates WHERE project_id='{member_project}'::uuid", "postgres"
        )
        peer_exists = query(f"SELECT count(*) FROM people WHERE id='{peer}'::uuid", "postgres")
        peer_requests = query(
            f"SELECT count(*) FROM requests WHERE project_id='{member_project}'::uuid", "postgres"
        )
        login_flow = query(
            "SELECT count(*) FROM auth_flows WHERE "
            "flow_hash=sha256(convert_to('dbcheck-login-flow','UTF8')) AND owner_id IS NULL",
            "postgres",
        )
        if (residual, peer_project, peer_updates, peer_exists, peer_requests, login_flow) != (
            "0", "open", "0", "1", "0", "1"
        ):
            raise AssertionError("Restricted-role account deletion left owner data or damaged a peer project.")
        print("Restricted-role account deletion cleared owned data and WebAuthn flow while preserving login flow and peer project.", flush=True)

        print("Temporary PostgreSQL integration passed: migrations 0001-0012 repeat; startup grants valid; auth flow single-use and size-limited; auth-start and GitHub quotas capped; account deletion cascades validated.")
    finally:
        if started:
            subprocess.run(
                [pg_ctl, "-D", str(data), "-m", "immediate", "-w", "stop"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
            )
        shutil.rmtree(base, ignore_errors=True)


if __name__ == "__main__":
    main()
