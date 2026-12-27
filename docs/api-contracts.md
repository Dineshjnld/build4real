# API contracts

Updated 2026-12-27. The Rust route table in `prototype/server/src/service.rs` is authoritative. This is a route inventory for the current implementation, not a generated OpenAPI specification. Many handlers still accept `serde_json::Value`; request bodies are therefore validated in handler code rather than a shared typed schema.

## Rust service

The `referral_note` operation on `POST /api/workspace` accepts an optional UUID `requestId` alongside the thread `id`, `body` and `confirm`. Apply migration 0007 before rolling out this handler. Retrying the same ID, thread, author and normalized message returns the thread ID without inserting again. A changed body with the same ID conflicts. Membership and mutual consent are checked on every attempt. Older clients that omit the ID retain the previous behavior.

The browser remembers the latest unconfirmed request per thread for 30 minutes in tab session storage, up to 16 threads. Only the thread and request UUIDs and expiry are saved. Matching receipts and account resets clear pending records. After reopening the form, re-enter the message and confirm again. Choosing “Send as a new message instead” starts a fresh request. If storage is unavailable, retry protection lasts only within the loaded page. Check chat before sending again after expiry or in another tab.

All requests pass through host validation and a 49,152-byte default request-body limit. State-changing browser requests require an exact allowed `Origin` in the relevant handler. Session-authenticated writes use the `b4r_session` cookie, owner checks and database transactions. Public reads return approved or public catalog data; private snapshots reauthenticate each request.

| Method and path | Contract and access |
| --- | --- |
| `GET /healthz` | Liveness response `ok`. Hosted liveness checks are exempt from host validation. |
| `GET /readyz` | Checks the app role and two session/flow grants within two seconds. Returns empty 200 or 503. Requires the configured Host. |
| `GET /api/studio`, `POST /api/studio` | Read or save the signed-in owner’s workflow graph. Writes validate graph structure and size. |
| `GET /api/workspace` | Current workspace snapshot. Anonymous callers receive public/demo-compatible state; a valid session adds owner-scoped data. `community_only=true` omits referral data. |
| `POST /api/workspace` | Confirmed workspace action. JSON carries an `op` plus operation fields. `start` creates a seven-day demo profile; other actions require a current session, and write operations check the account lock and current ownership/revision. The action set includes projects, applications, profile settings, referrals, screening, schedules, reports and deletion. |
| `GET /api/auth/status` | Session status, expiry, passkey and active-session metadata for the current session. |
| `POST /api/auth/begin` | Strict JSON `{op, confirm, label?}`. Starts discoverable login, passkey registration or re-verification; returns public WebAuthn options and sets a short-lived HttpOnly flow cookie. |
| `POST /api/auth/finish` | Strict JSON `{credential}`. Consumes the flow once and verifies the WebAuthn result. Returns success and sets/clears session and flow cookies. |
| `POST /api/auth/manage` | Strict session-authenticated management operation: `logout`, `end_others`, `end_session` or `remove_key`, with optional session/key ID as required. Passkey-protected sessions need recent verification for non-logout operations. |
| `GET /api/referrals` | Current referral snapshot, scoped to the identity resolved from the session. |
| `GET /api/referrals/stream` | Authenticated SSE invalidation signal; emits `sync`, not private data. Six connections per member, five-minute lifetime. |
| `GET /api/referrals/evidence` | Owner-scoped evidence state and referral flow data. |
| `GET /api/referrals/city` | Public/referral search by city and validated query parameters. |
| `GET /api/referrals/catalog` | Current public referral catalog. |
| `GET /api/skills/{record}` | Skill record details; validates record ID and applies owner/eligibility rules. |
| `POST /api/skills/repository` | Confirmed GitHub repository preview/reservation. The handler validates the public repository URL and applies shared owner/service quotas. |
| `GET /api/openings` | Approved current project openings. |
| `GET /api/startups` | Approved startup directory rows. |
| `GET /api/opportunities` | Approved, unexpired opportunities. |
| `GET /api/model` | Reports whether the local Rust inference route has a configured key; hosted mode reports unavailable. |
| `POST /api/ai/chat/completions` | Local-only, publisher-funded OpenAI-compatible streaming request. Requires allowed Origin, rejects caller Authorization, accepts at most 24 messages and 12 allowlisted tools, and is disabled in hosted mode. Returns upstream SSE chunks. |

Rust errors use JSON `{ "error": "..." }` with an appropriate HTTP status. Database errors surface a generic workspace-unavailable response; the shared SQLx error handler logs only a validated SQLSTATE or a generic marker.

## Local Python map service

`prototype/city_agent.py` listens on loopback port 8748. It requires the local app's exact Origin, exact `Host: 127.0.0.1:8748`, `text/plain`, one `Content-Length`, no transfer encoding and a body of 1–640 bytes. Routes include `/status`, `/plan`, `/local-shortlist`, `/openai`, `/gemini`, `/scout`, `/navigate`, `/event-search`, `/project-search`, `/shortlist`, `/world`, `/india`, `/map-labels`, `/feeds`, `/jobs` and `/events`. The routes use deterministic local paths where possible; provider routes are optional and concurrency bounded per process.

The optional Node search service listens on loopback port 8749. `GET /healthz` reports index readiness, record count, snapshot time and partial status. `POST /search` accepts a validated JSON search object in a `text/plain` body of 1–4,096 bytes and returns public results with snapshot time and elapsed milliseconds. It requires the exact local Origin and Host. Static builds use a Web Worker fallback. These local service contracts are not public hosted API guarantees.

## Public agent endpoints

The full Rust service exposes static manifests and agent cards such as `/agent-manifest.json`, `/build4real.network.json`, `/agent-mcp.json` and `/.well-known/*`. The separate MCP Worker exposes read-only public tools under `/mcp`; its body limit, prompt validation and route scope are covered by `deploy/mcp-worker/worker.test.mjs`. The independent LLM proxy is not Rust-session-authenticated; its origin allowlist is not user authentication.

## Contract gaps and maintenance

- There is no generated OpenAPI document or schema-first request/response layer for the workspace action union.
- Error payloads are consistent in shape but not documented as a versioned public contract.
- Browser action names and Rust handler branches must stay synchronized; JavaScript contract tests cover registered actions but cannot prove all database behavior.
- Hosted route behavior, cookies, CORS and reverse-proxy headers still require deployment-level verification.
- Before opening these routes to permanent accounts, add typed request/response schemas, versioned compatibility rules, auth/role tests and per-operation size and rate budgets.
