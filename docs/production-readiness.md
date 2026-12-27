# Production readiness

Updated 2026-12-27. **Not production-ready.** This status reflects the checked-out source and available local verification. No live Render/Vercel service or production database was changed or inspected.

## Verified local controls

- The public static build is read-only for private workspace operations. Desktop and mobile route walkthroughs pass locally.
- Rust state-changing browser routes validate Origin, use owner-scoped transactions and run with a database role checked at startup for restricted privileges.
- Session and passkey tokens are random; database rows store SHA-256 digests. Hosted Rust responses append `Secure` to cookies and set HSTS. This source behavior has not been checked on the deployed host.
- WebAuthn ceremony state is database-backed, short-lived, size-bounded and single-use. Shared Postgres reservations cover passkey starts and GitHub previews. These properties were exercised against a disposable local PostgreSQL cluster.
- Account-bound WebAuthn state and related data have deletion cascades verified in the disposable integration run. Demo profile deletion and permission boundaries remain demo-oriented.
- Agent actions require typed action registry checks and user review for writes. Conversation, trace, steering and event queue sizes have local regression coverage. Deterministic discovery remains available without model providers.
- `npm test` passes 52 tests. The public build and browser walkthrough pass at desktop and mobile widths. Targeted Python database, credential and offline-agent checks pass.

## Release blockers

| Gate | Evidence needed before production use | Current status |
| --- | --- | --- |
| Rust build and test | `cargo test --locked`, formatting/lint checks and a release Docker build against the current lockfile | Local Rust 1.95 debug tests, optimized release build, Clippy, Cargo fmt and disposable HTTP referral checks passed. Docker release image built successfully with the current lockfile. Runtime files, embedded JSON assets, migrations, non-root image user and fail-closed startup without DB configuration were inspected. A disposable TLS PostgreSQL smoke test applied migrations `0001`–`0007`, connected through the Render launcher as `b4r_app`, and checked `/readyz`, homepage, auth status and agent asset routes. |
| Persistent database | Provisioned external TLS Postgres, least-privilege roles, migration dry run and verified connection/pool behavior | Source and local disposable DB are prepared; no hosted database is provisioned or connected. |
| Recovery and durability | Automated backups, retention, restore rehearsal, RPO/RTO and operator access controls | Not configured or verified. |
| Permanent identity | Chosen OSS identity integration, email verification, account recovery, session revocation, safe identity linking, account export/deletion policy and migration plan | Current auth is a seven-day demo passkey system. No permanent identity provider is configured. |
| Abuse controls | Trusted edge identity for per-user auth-start limits, durable provider budgets and monitoring | Auth-start limit is shared but global; a caller can exhaust it. Proxy limits are per-IP and do not cap provider spend. |
| Hosted deployment | Render service definitions, secret configuration, migration procedure, health/readiness check, rollback and real response-header/browser checks | Blueprint now defines the static site and Docker app with `/readyz`; `B4R_DB` remains a protected manual value and PostgreSQL is external. No live Blueprint sync or deployed verification. |
| Privacy and retention | Approved retention rules for account, report, moderation, referral and agent records; user export and deletion semantics for permanent identities | Demo expiry and cascades are implemented; permanent-account policy remains open. |
| Security review | Full source/dependency scan and resolution of findings | Source-level review is partial. Codex Security workers could not start under the current host profile; Defense Factory scan tools are not exposed in this session. |
| Capacity and cost | Representative load test, DB pool saturation test, provider outage test and workload-based cost ceiling | No production capacity claim or global model spend budget is established. |

## Release sequence

1. Provision staging TLS PostgreSQL, apply and verify migrations `0001`–`0007`, configure `B4R_DB` in Render, then run the image against that staging database and exercise health, authentication and public routes. The image build itself has passed locally.
2. Rehearse backup restoration before using any real user data.
3. Decide permanent identity, retention, export and recovery behavior. Stage the chosen open-source OIDC/passkey provider and implement a compatibility migration without disabling demo accounts prematurely.
4. Establish trusted edge rate limits and provider-side spend caps. Keep publisher-funded inference disabled until shared budgets and failure behavior are verified.
5. Deploy only after staged smoke tests. Verify actual Set-Cookie, CSP, HSTS, CORS, health, TLS database connections, passkey ceremonies, and the Vercel-to-Render origin/proxy path in a browser.
6. Run privacy-safe capacity and recovery checks, document the measured limits, then review the exact release diff and rollback plan.

## Operating caveats

- Cloud Run and Kubernetes remain deferred; Render is the intended host.
- The local demo database and existing app process are not a production recovery plan.
- The public LLM proxy is a separate unauthenticated service. An Origin allowlist is not identity authentication.
- No infrastructure estimate in this repository is a measured bill or guaranteed free-tier commitment.
- Existing uncommitted work is preserved and has not all been individually validated. Check `docs/implementation-progress.md` for the current evidence log.
