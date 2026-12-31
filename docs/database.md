# PostgreSQL and data lifecycle

Updated 2026-12-27. The app's local workflow still creates a private loopback PostgreSQL cluster. The hosted Docker image now requires external PostgreSQL and does not run a database server in its container.

## Connection and migration paths

- The Rust service reads `B4R_DB`; the hosted launcher also accepts `DATABASE_URL`. It requires a PostgreSQL URL with TLS mode `require`, `verify-ca` or `verify-full`. A URL without an explicit mode is normalized to `sslmode=require`; `disable`, `allow` and `prefer` are rejected.
- The local `run_local.py` workflow continues to start its loopback-only database on port 55476. Local-only connections use `sslmode=disable` because the listener is bound to `127.0.0.1`.
- The numbered files in [`prototype/server/migrations`](../prototype/server/migrations/) are applied by [`prototype/db_migrations.py`](../prototype/db_migrations.py). A checksum ledger rejects edits to an applied migration; future schema changes need a new four-digit migration file.
- [`prototype/provision_db.py`](../prototype/provision_db.py) is a one-time operator command. It creates `b4r_app`, `b4r_review` and `b4r_feed` as restricted roles, then applies pending migrations. It creates no sample accounts or projects. The database owner credentials used for this command must never be installed in the web service.
- `b4r_app` is the only database login passed to the Rust service. Startup checks the role's privileges and refuses broader roles. `b4r_feed` can only replace the public referral catalog. `b4r_review` has the reviewed moderation reads and status updates. The moderation role is not used by the app process.
- Pending WebAuthn state is stored in `auth_flows`, with only the SHA-256 digest of its random browser lookup token. State rows are capped at 64 KiB and expire in two minutes. Registration and re-verification flows are linked to the authenticated profile and cascade on profile deletion; discoverable login flows have no owner until authentication succeeds. The finish endpoint deletes each flow atomically, so retries cannot replay a consumed ceremony. The app role can select, insert and delete these flow rows; `PUBLIC` has no table access.
- The WebAuthn state serialization feature is enabled only because the state is stored server-side in PostgreSQL. The crate warns against client-side serialization because replaying an old state can bypass authenticator interaction; its documentation explicitly lists database storage as a safe server-side case. See [webauthn-rs state serialization guidance](https://docs.rs/webauthn-rs/0.6.3/webauthn_rs/#allow-serialising-registration-and-authentication-state).
- Unauthenticated GitHub repository previews reserve a shared database-backed budget of 45 calls per hour across replicas and 10 per account. Failed outbound lookups count against the quota. The Rust service can select/delete attempt rows and insert only the owner column; `PUBLIC` has no table access.
- Passkey ceremony starts reserve a shared database-backed budget of 60 attempts per minute across replicas. An advisory transaction lock serializes quota checks; expired rows are removed during reservation. The app role can select, insert and delete attempt rows, with no update or truncate access; `PUBLIC` has no table access.
- `B4R_FEED_DB` is optional. When set, the app container's launcher imports the checked-in, validated referral snapshot through the `b4r_feed` login. If a snapshot contains no valid rows or the refresh fails, the current catalog is retained. No database password or URL is added to the Rust child process other than its own app URL.

## One-time operator setup

1. Create a PostgreSQL database in the same region as the Render service where the provider supports a private connection. Keep a separate copy of the database-owner URL for the bootstrap step.
2. Set `B4R_MIGRATION_DB` and three independent random values, each at least 32 characters, as temporary environment variables in the trusted operator shell: `B4R_APP_DB_PASSWORD`, `B4R_REVIEW_DB_PASSWORD`, and `B4R_FEED_DB_PASSWORD`. Do not type these into a committed `.env` file or command arguments.
3. Run `python prototype/provision_db.py` from the repository root. It prints migration versions and keeps connection URLs and passwords private. The owner login must be permitted to create roles and schema objects.

For an existing database with the three restricted logins, run `python prototype/provision_db.py --existing-roles` with the database-owner URL in `B4R_MIGRATION_DB`. The command validates the logins, applies pending migrations through the checksum ledger, and leaves role passwords unchanged. After applying `0012` on Render, run `python tools/check-telegram-connection.py --publish-temporary-test-on-render` to verify what users see in Connections. Then run `python tools/check-team-exchange.py --publish-temporary-test-on-render --require-team-relay` to verify that private team update events are being recorded.
4. Configure the app service with `B4R_DB` for the `b4r_app` login. Configure `B4R_FEED_DB` only if the public referral catalog should refresh from the snapshot. Both URLs must target this database and use TLS. Remove the bootstrap environment variables from the operator shell after the command.
5. Start the service and confirm its startup privilege check succeeds. If it fails, keep the service offline and fix the role grants; do not switch to a database-owner login.

The bootstrap does not migrate existing live records. Moving a running installation requires a verified backup, restore rehearsal, record counts, relationship checks, application-readiness checks, and an explicit cutover plan. The current data remains fictional demo data and profiles under `demo-v2` still expire after seven days. External storage does not change that account policy or turn demo identities into permanent accounts.

## Provider and cost fit

Free plans are useful for prototypes and can retain data between ordinary restarts, but their resource, availability and recovery limits do not establish production durability.

| Provider | Current official entry limits | Fit for this app |
| --- | --- | --- |
| Render Postgres | Free: 1 GB, expires after 30 days, no backups or managed pooler. Paid compute starts at $6/month plus $0.30/GB/month storage. | Best network fit beside a Render app. Free is a time-limited integration test. Use a paid plan and verify its backup window before durable accounts. |
| Neon | Free: 100 compute-hours per project each month, 1 GB storage and 5 GB egress per project; no credit card required. Paid Launch is usage-based. | Good low-cost prototype candidate. Compute can scale to zero, so capacity depends on usage. Set a spending alert and watch monthly compute before accepting persistent user dependence. |
| Supabase | Free: 500 MB database, shared CPU/500 MB RAM, 5 GB egress, two active projects; projects can pause after a week of low activity. Pro starts at $25/month and includes daily backups retained for seven days. | Convenient managed service and familiar Postgres URL. Free pausing and small capacity suit experiments; Pro is a predictable baseline if its features and price fit. |
| Self-hosted PostgreSQL | No provider database fee; compute, storage, networking, patching, backup, monitoring and on-call still cost money. | Not the current choice. The app-container database has been removed, but no separate managed host or recovery system is provisioned here. |

The current code is provider-neutral; it does not create a provider project or choose a plan. Render's own docs say its free services are not for production and its free Postgres expires after 30 days. A free database plan cannot satisfy the brief's continuous-service, backup and restore expectations by itself.

## Backups and restore

No backup job is configured by this repository and no restore has been tested. Before persistent accounts, choose a provider plan with an explicit recovery window, document the operator and schedule, keep encrypted backups outside the primary database project, and rehearse restoring into an isolated database. After restore, verify the migration ledger, role restrictions, passkey/session behavior, project relationships, referral-consent state and expiry policy before routing traffic. Never run a restore over the only copy of live data.

## Verified references

- [Render free instance limits](https://render.com/docs/free)
- [Render Postgres connection URLs and TLS](https://render.com/docs/postgresql-creating-connecting)
- [Render Postgres pricing](https://render.com/hosting/postgresql)
- [Neon plans](https://neon.com/docs/introduction/plans)
- [Neon pricing](https://neon.com/pricing)
- [Neon TLS connections](https://neon.com/docs/connect/connect-securely)
- [Supabase pricing](https://supabase.com/pricing)
- [Supabase free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
