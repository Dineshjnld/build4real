# Current architecture

This document describes the checked-in implementation, including known limits. Planning files are not treated as proof that a feature is deployed.

## Runtime shapes

### Public static demo

`tools/build-public.mjs` creates `dist/` from the browser app and public data. The build is intentionally read-only for private workspace features. `tools/check-public.py` runs a Chromium walkthrough of public discovery, search, agent and navigation flows. Root `render.yaml` describes the public static site and a separate Docker API service. Root `vercel.json` describes the static build.

### Full local demo

`prototype/run_local.py` initializes the private local PostgreSQL database and refreshes the referral catalog, then starts:

- Rust/Axum app on port 8746. It serves the UI, passkey ceremony, workspace APIs, public catalog endpoints and auth.
- Python city agent on port 8748, using loopback-only access.
- Node search service on port 8749 when Node is available. The browser also has a Web Worker fallback.
- A separate Rust partner demo on port 8747 when its binary is built.

The local launcher filters environment variables before starting child processes. Provider credentials are not copied into the Rust service process by this launcher.

### Hosted Docker app

The Dockerfile builds the Rust API in a release stage and uses a slim Debian runtime with Python and the PostgreSQL client. It runs as numeric unprivileged user 65534. `prototype/render_demo.py` requires an externally provisioned TLS Postgres URL and starts only the Rust process. It does not create database roles, run schema migrations, create samples, or start a database daemon. The app URL must authenticate as `b4r_app`; the public catalog importer can receive the separately scoped `B4R_FEED_DB` URL. The provider and backup plan still need to be chosen and configured.

The root `render.yaml` describes the static site and the Docker API service with a `/readyz` health check. The API service receives `B4R_DB` as a manually configured secret; the Blueprint does not provision PostgreSQL. No live database or deployment was changed. Setup and provider limits are recorded in `docs/database.md`.

## Request and trust boundaries

1. Browser code handles rendering and public discovery. Public data is loaded from snapshots and static files.
2. The full app calls Rust APIs. The service checks the Host header and requires exact allowed Origins for state-changing routes.
3. Rust authenticates demo sessions from an HTTP-only cookie. Session hashes and passkeys are stored in PostgreSQL. Sensitive account changes require recent passkey verification.
4. Workspace actions check current owners, project memberships and state in SQL transactions. The application role is intentionally restricted by [`0002_restricted_roles.sql`](../prototype/server/migrations/0002_restricted_roles.sql) and a startup privilege check in `service.rs`.
5. Agent tool calls pass through an allowlisted registry and are reviewed before consequential actions. The user-authored changes add additional actions and federated read-only capabilities; these require review against each server-side handler and manifest.
6. Optional model calls leave the application boundary for a user-selected provider or a publisher-funded proxy. Provider calls can include user-entered prompt content. The public LLM proxy is an independent Cloudflare Worker and does not inherit Rust API authentication.

## Authentication lifecycle

- Accounts are fictional demo profiles, with a seven-day lifetime.
- A browser starts with a temporary session; optional discoverable passkeys can be added for future sign-in.
- Sessions expire no later than twelve hours after verified sign-in and are database-backed.
- A maximum of four passkeys and five active sessions are enforced in application code.
- WebAuthn ceremony state is held in PostgreSQL for two minutes. The random browser lookup token is hashed before storage, flows are atomically consumed once, and an advisory lock coordinates the 128-flow capacity across replicas. Passkey-start throttling is a shared database-backed 60-per-minute limit.
- The implementation has no durable email identity, email verification, password fallback, account recovery, organization model or identity-provider linking.

## Data and background work

- PostgreSQL stores demo people, projects, requests, workspace state, passkeys, sessions, short-lived WebAuthn ceremony state, shared GitHub preview budget rows, referrals, screenings and scout schedules.
- Numbered SQL files in `prototype/server/migrations/` are applied by the local setup or the one-time `prototype/provision_db.py` operator command. A checksum ledger is owned by the migration role; application startup does not apply DDL.
- The Rust service is authoritative for private workspace mutations and restricted SQL permissions.
- The hosted Docker path requires TLS and a restricted application role. Database provisioning is external. Backup scheduling, restore rehearsal, retention beyond the demo lifecycle and external provider configuration remain outstanding.
- Public jobs/events and other catalogs are represented by snapshots. Python sync scripts refresh third-party job boards, events and other public sources.
- The GitHub workflow can refresh scheduled feed snapshots with a read-only repository token and upload the results as a seven-day artifact for review. It does not commit or push generated changes. It only becomes active after it is pushed to GitHub.

## Scaling and reliability limits

- The source can connect to external Postgres, but no managed persistent database is configured or tested in this repository snapshot.
- WebAuthn pending flows, passkey-start budgets and GitHub repository preview budgets are shared through PostgreSQL. Public LLM proxy per-IP windows are serialized through one SQLite-backed Durable Object per HMAC-derived client address; this is still not a global spend ceiling.
- The static build is independent and does not require the Rust API for its read-only path.
- Several agent services run only in local development. Hosted parity is not established.
- No measured production capacity, recovery objective, backup/restore result or multi-instance verification has been established.
