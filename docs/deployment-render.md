# Render deployment path

Updated 2026-12-27. This is a source-based runbook for the current checkout. It is not evidence that either service or a database is configured in Render.

## What this repository configures

- Root [`render.yaml`](../render.yaml) describes the static site and the Docker API service. The static site runs `node tools/build-public.mjs` and publishes `dist/` with the checked-in security headers. The API service uses the verified Dockerfile, the `starter` web plan and `/readyz` for its health check.
- Root [`vercel.json`](../vercel.json) builds the same public static app. A separate [`deploy/vercel/vercel.json`](../deploy/vercel/vercel.json) rewrites app requests to `https://build4real-app.onrender.com` and disables caching.
- [`Dockerfile`](../Dockerfile) builds the full Rust/Python app image. The Blueprint describes the service but does not provision PostgreSQL. `B4R_DB` is declared with `sync: false`, so its secret value must be entered through Render's protected configuration flow.
- [`prototype/render_demo.py`](../prototype/render_demo.py) starts the Rust app only after validating an external PostgreSQL URL and the Render hostname. It does not provision roles, apply migrations, run a database daemon, or create sample records.

Keep the static service and full app responsibilities explicit. The static route is read-only; the full app requires PostgreSQL. The Docker image and Blueprint were validated locally, but no live service, provider database, backup schedule or restore procedure was configured during this work. The `starter` plan is a paid resource if provisioned.

## One-time database preparation

Follow [`database.md`](database.md) from a trusted operator shell. Run `python prototype/provision_db.py` with the owner URL in `B4R_MIGRATION_DB` and three independent role secrets in environment variables. The command applies numbered migrations and creates `b4r_app`, `b4r_review` and `b4r_feed`. Do not put the owner URL or role secrets in the app service, image, repository, or process arguments.

The current migrations create demo accounts and policy only when application requests do so; provisioning creates no members. The database still uses seven-day fictional demo identities. A successful migration is not a backup or restore test.

## Full app environment

The Docker image defaults `B4R_RENDER=1`. The hosted launcher expects:

| Variable | Requirement |
| --- | --- |
| `RENDER_EXTERNAL_HOSTNAME` | Platform-provided host ending in `.onrender.com`; the Rust service validates the hostname before serving. |
| `PORT` | Platform-provided listener port. |
| `B4R_DB` | TLS PostgreSQL URL for the restricted `b4r_app` role. `DATABASE_URL` is accepted as a fallback. The launcher normalizes a missing SSL mode to `require`; `verify-ca` and `verify-full` are also accepted. |
| `B4R_FEED_DB` | Optional TLS URL for `b4r_feed`, which can only replace the public referral catalog. If absent, the launcher skips refresh and leaves any existing catalog rows untouched; a newly provisioned database may therefore have no catalog rows. If refresh fails, existing rows are retained. |

The Python launcher strips unrelated environment values before `exec` of the Rust child. The migrations provision a `b4r_review` login with separate grants, but this checkout does not verify a running moderation process that uses it. The app process does not use that login.

For the current Vercel proxy rewrite, the app hostname is hard-coded as `build4real-app.onrender.com`. If the actual service hostname differs, update the proxy destination, passkey RP origin assumptions, and corresponding checks together before deployment. Do not change only one side: passkey credentials are bound to their relying-party origin.

## Health and security behavior

- `/healthz` returns `ok`. It is a liveness response and does not run a fresh database query. The process performs a database connection and restricted-role check during startup; use `GET /readyz` with the configured Host for runtime checks. Expect 200 for a reachable app role with session read and flow insert privileges, or 503 on failure or a two-second timeout. Verify on a rebuilt binary before configuring the probe.
- State-changing API routes require an allowed exact Origin. Hosted cookies are marked `Secure`; the service adds HSTS and its CSP. The root static service has a separate header policy. Verify the actual response headers on both services before relying on these source settings.
- The app listens on `0.0.0.0` in hosted mode and uses the platform port. No configured persistent volume or local database is part of the hosted container.
- Publisher-funded model access is disabled in this Rust hosted path because no hosted API key is read. The public edge LLM proxy is a separate service; its per-IP quotas are serialized through SQLite-backed Durable Objects across Worker isolates, but it has no verified global provider spend ceiling. Its free-plan Durable Object allowance can also be exhausted, in which case requests fail closed.

## Pre-deployment and recovery gates

Before exposing the full app to users:

1. Confirm Cargo tests and clippy pass for the exact checked-in Rust source, and build the Docker image with `--locked`.
2. Provision PostgreSQL in the selected region, apply migrations, and start the app using only `b4r_app`. Confirm the exact startup-role check succeeds.
3. Verify the Vercel rewrite, host/origin pair, passkey origin, static headers, app headers, `/healthz`, API behavior and bridge embedding on the deployed URLs.
4. Configure provider backups and retention, restore an encrypted backup into an isolated database, verify row counts and relationships, then rehearse an application rollback against the restored copy.
5. Define maintenance ownership, database monitoring, an operator contact, and an incident/restore procedure. Do not treat the health liveness route as database readiness.
6. Put passkey-start abuse controls at a verified trusted edge or define a provider-supported client identity boundary. The current Rust quota is shared globally at 60 starts per minute; do not key it from arbitrary forwarded headers.

Use additive forward migrations. The migration checksum ledger rejects edits to applied migrations, so do not edit or delete a migration to roll back schema. For a failed app release, restore the prior application image only when its code is compatible with the current schema; otherwise fix forward or rehearse a data-safe database restore. Never run restore commands against the only copy of user data.

## Current operational gaps

- No live Render service or external database was inspected or changed.
- `render.yaml` now defines the static site and Docker app, but no live Blueprint sync or deployed request has been verified.
- The Blueprint does not create PostgreSQL. Operators must configure `B4R_DB`, provision roles and apply migrations before the app can become ready.
- Local Rust tests, formatting, Clippy, the release build and the Docker image build passed. A disposable TLS PostgreSQL smoke test also passed through the built Render launcher. Live Render TLS, readiness, browser and header behavior remain unverified.
- No provider backup, restore, alerting, request metrics, or production readiness test has been configured.
- Cloud Run and Kubernetes remain deferred.
