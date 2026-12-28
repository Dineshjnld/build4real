# Testing and verification

Updated 2026-12-27. Commands below run locally and do not contact or modify Render, Vercel or GitHub. The database integration command creates an isolated temporary PostgreSQL cluster.

## Focused Python checks

Run from the repository root:

```powershell
python prototype/db_config_test.py
python prototype/sync_oss_test.py
python prototype/db_integration_test.py
python prototype/local_shortlist_check.py
python prototype/map_planner_test.py
python -m py_compile prototype/db_connection.py prototype/db_migrations.py prototype/provision_db.py prototype/sync_oss.py prototype/sync_oss_test.py prototype/db_integration_test.py
```

`db_config_test.py` checks TLS URL policy, secret-safe child environment handling, ordered migration names, and least-privilege migration declarations. `sync_oss_test.py` checks malformed GitHub fields and canonical issue URLs. `db_integration_test.py` requires PostgreSQL `initdb`, `pg_ctl` and `psql` on `PATH`; it creates a trust-authenticated loopback-only temporary cluster under the OS temp directory, applies migrations twice, evaluates the exact Rust startup-role SQL, tests auth-flow single-use and size constraints, checks the shared auth-start and GitHub preview caps, seeds account-bound and account-agnostic auth flows, then extracts and runs the exact account-deletion SQL statements from the Rust handler as `b4r_app`. It verifies account-bound flows and dependent rows cascade, account-agnostic login flows remain until expiry, and an accepted peer project reopens with private updates removed. The script stops and removes its own temporary cluster in `finally`.
`local_shortlist_check.py` runs with system Python and no optional agent SDK installed. It checks the dependency-light offline parser, concurrent requests, basic map planning, ambiguous inputs, and that local execution makes no socket connection.
`map_planner_test.py` checks that Gemini credentials are attached to the ADK model's client configuration and do not mutate the process environment.

## JavaScript tests

Run from `prototype/`:

```powershell
npm test
```

This runs the checked-in browser-agent, network-contract, trace-retention, action-state retention, LLM proxy and MCP Worker suites. It does not compile or test the Rust service.

## Public build and browser checks

Run from the repository root:

```powershell
node tools/build-public.mjs
python tools/check-public.py
python prototype/design_check.py --tag local-check --widths 320 360 390 430 768 1024 1280 1366 1440 1920
```

The build/check commands exercise the public static app. The design sweep captures route/viewport screenshots and reports layout/accessibility checks. It does not validate hosted response headers or the externally embedded bridge.

## Rust checks and current limits

When Cargo is available:

```powershell
cargo test --locked --manifest-path prototype/server/Cargo.toml
cargo clippy --locked --manifest-path prototype/server/Cargo.toml --all-targets -- -D warnings
python prototype/db_integration_test.py --http
```

The HTTP option builds the same Rust service as a separate Cargo example so a running development binary can stay open. It requires Python requests, Cargo and the PostgreSQL command-line tools. It uses a temporary database and an independent loopback port. The locked unit test build passed with Rust 1.95.

## Release Docker smoke test

Build the image first, then run from the repository root:

```powershell
docker build --pull=false --progress=plain -t build4real-release-check .
python prototype/docker_smoke_test.py --image build4real-release-check
```

The smoke test requires Docker and network access to build a temporary PostgreSQL 16 Alpine image. It creates an isolated Docker network, starts PostgreSQL with a throwaway TLS certificate, runs the image's `provision_db.py` against the empty database, and starts the built app through its normal Render launcher with the restricted `b4r_app` URL. It checks `/readyz`, `/`, `/api/auth/status` and `/assets/agent-floor.js`, then removes its named containers, network and temporary PostgreSQL image. It creates no sample profiles, uses no hosted credentials, and does not contact Render. The TLS certificate and generated role passwords are used only inside this test. This verifies the local image path; it does not replace an actual Render deployment check.

## Current verification record

- 11 Python database-configuration tests pass.
- 2 OSS importer tests pass.
- The temporary PostgreSQL integration suite passes for migrations `0001` through `0007`, repeat application, exact app-role startup privileges, auth-flow single-use and size limits, shared auth-start cap, GitHub owner/global caps, concurrent referral note retries, consent withdrawal, account-bound flow deletion, and account deletion cascades with peer-project preservation.
- 50 JavaScript tests pass.
- The no-SDK local shortlist and map-planning test passes under the system Python interpreter.
- The public route/build and viewport results are recorded in [`implementation-progress.md`](implementation-progress.md).
- The release Docker image builds with the locked Rust dependencies. `docker_smoke_test.py` passed using an isolated TLS PostgreSQL instance: all seven migrations, restricted-role readiness, homepage, auth status and agent scene asset routes.
- No live service, repository workflow, cloud account or deployment was changed by these checks.
## Agent floor choreography

Run `python prototype/agent_floor_check.py` with Playwright Chromium installed. The isolated fixture serves local assets through browser routing and substitutes a deterministic timeline for the animation clock. It checks the four visitors, pause during a return, a synthetic task interrupt, reduced motion and disposal at 390 and 920 px. Inspect `research/agent-visits/` for station spacing and gaze. This check does not measure frame rate or run a model.

## Full app browser journeys

With the rebuilt local launcher running on port 8746, run `python prototype/plan_browser_check.py`, `python prototype/agent_ui_check.py` and `python prototype/community_check.py --no-webgl` sequentially. The plan and community checks create temporary demo profiles and delete them afterward. The community check also creates a local test project and verifies that a second browser receives the exact approved agent exchange. Use an isolated development database.
