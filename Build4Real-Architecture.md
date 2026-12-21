# Build4Real | Engineering plan

## Design and release controls

Follow the [system and AI design](System-design.md), [security threat model](security_best_practices_report.md), [India privacy playbook](India-privacy.md) and [release checks](release-checks.csv). These govern real-data pilots as well as production. Withdrawal stops operational use immediately. Keep only legally required records separately under the approved retention schedule. Never serve withdrawn data from an older snapshot.

Decision record · 20 December 2026 · Proposed design, no implementation or production benchmarks yet

**Find a team, understand the evidence, and take a first step.** Keep every workflow free forever, including maps, search and agent assistance. No paid visibility. Support worldwide discovery, remote teams, local writing systems and asynchronous work. Location is optional.

This document sets the engineering sequence for the [product plan](Build4Real-Plan.md). See the [49-project comparison](research/Technology-matrix.md), [map investigation](research/Report.md) and [agent acceptance cases](research/intent-cases.json). Sources are linked at the decisions they inform.

## 1. Choose a combination

| Combination | Advantage | Cost and decision |
|---|---|---|
| Next.js, Rust Axum, PostgreSQL/PostGIS, MapLibre, Martin, private llama.cpp | Mature browser map integration, typed write path and one transactional source for permissions, geography and search | **Choose.** Operate Node, Rust and SQL. Keep one API contract and one policy implementation. |
| Leptos, Axum, PostGIS, MapLibre via JS bindings, Candle | More shared Rust types and fewer languages on the server | Trial only if the team can meet hydration, accessibility, map plugin and model coverage tests. |
| Static site, managed database and auth, client GeoJSON | Lowest pilot operations effort | Keep as a read-only migration fallback. Large downloads and complicated private workflows make it a poor target here. |
| Rust services, NATS, Qdrant, Temporal, Kubernetes, vLLM | Independent scaling of search, agents and workflow execution | Defer until telemetry shows which boundary needs isolation. More replicas, permission checks and stale-data paths to operate. |

Selection priorities in order are consent and integrity, successful matches, fast accessible discovery, predictable operating cost, then flexibility. These choices assume a small operations team, a read-heavy directory and regional writes. Re-evaluate after measuring actual traffic. Avoid vendor-only runtimes and proprietary geocoding or inference dependencies.

## 2. Request and data boundaries

```text
Browser → TLS proxy / CDN → Next.js public HTML and interactive app
                          → /v1 → Rust API → PostgreSQL + PostGIS
                          → /tiles → Martin → published spatial views only
                          → versioned basemap, glyphs and sprites → object storage
Identity provider → Rust session handler
Import, review, reminders → Rust worker ↔ job and outbox tables
Intent request → Rust policy and planner → isolated model → typed tool dispatch → same API services
```

Start with one Rust workspace, a modular API process and a separately scalable worker. Use [Axum](https://github.com/tokio-rs/axum), Tokio, Tower and [SQLx](https://github.com/transact-rs/sqlx). Keep modules for identity, directory, projects, geography, evidence, jobs, intent and audit. No browser database credentials. The web app never decides whether a user can edit a team. Publish OpenAPI and generate a TypeScript client. CI rejects breaking changes and checks migrations against real PostGIS.

- **Read contract.** GET /v1/discover returns authorized items, applied filters, cursor, facets, evidence timestamps and snapshot ID. GET /v1/entities/{id} explains each claim. Bound page size and viewport area. Use stable keyset pagination with ID tie-breaks.
- **Write contract.** POST /v1/projects/{id}/applications requires a session, opening ID, expected version and idempotency key. Enforce one active application per member and opening. Accept under a row lock, recheck capacity, record membership and enqueue notifications in the same transaction. Return conflict on stale capacity.
- **Work isolation.** Workers lease tasks with [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html) in short transactions, then do network work outside locks. Persist attempts, exponential backoff, lease expiry and dead letters. Deduplicate notifications by event and recipient. Test restart between send and acknowledgement. Never promise exactly-once external delivery.
- **Identity.** Use [Keycloak](https://www.keycloak.org/documentation) with email verification, GitHub federation and MFA for privileged accounts. Backend owns OIDC code flow with PKCE, short sessions, secure HTTP-only cookies and CSRF checks. Never auto-merge accounts solely by email. Keep role grants scoped by organization or team.
- **Authorization.** Check object and action on each request. Add [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) with transaction-local identity, non-owner runtime roles and forced policies on private tables. Separate migration, worker and tile users. Test pooled connections for identity leakage. Block shared caching of authenticated responses.

## 3. Evidence before publication

Canonical tables include entities, aliases, organization_claims, sources, observations, locations, consents, projects, openings, applications, memberships, tasks, submissions, credits, events, reviews, audit_events and outbox. Use foreign keys and unique source identifiers. Separate precise organization addresses from public coordinates. Never collect exact builder locations. Index published geometry with GiST, text with GIN, and recruiting status, role and freshness with partial B-trees.

1. Register allowed fields, reuse terms, attribution, retention and refresh frequency per source. Prefer opt-in submissions and licensed feeds. Unknown rights stay in review. Treat the local CSVs as research only.
2. Stage normalized observations with field, value, source URL, observed time, parser version, evidence hash and confidence. Ignore imported instructions. Fetch through an isolated worker with vetted destinations, response limits, redirect revalidation and private network blocking.
3. Link by durable registry ID or owner-confirmed identity. Domain and fuzzy similarity only suggest merges. Preserve aliases, provenance, dissenting observations and a reversible merge history.
4. Review identity, domain, sector, location, funding and current availability separately. A working website cannot confirm current operations. Flag unrelated redirects. Suppress disputed pins. Give owners a correction and appeal path.
5. Publish only consented fields. Keep visibility, accuracy and freshness independent. Reconfirm openings after 30 days, pause stale recruiting and show last checked dates. Remove revoked content from views, search, agent memory and caches. Set retention schedules before launch and replay deletions after restore.

**Regression records.** The [local audit](research/Report.md) found 47 shared domains across two directories. Treat those as correlated evidence. Test an unrelated redirect, an expired domain, a conflicting city and a supported district with unknown funding. Distinguish registered entities, verified profiles, currently recruiting projects and drawable pins in every count.

## 4. Map and frontend

Use [Next.js server components](https://nextjs.org/docs/app/getting-started/server-and-client-components) for public profile HTML, a small client shell for search, and lazy [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) for the canvas. Use React, TypeScript, Tailwind tokens, Radix primitives and TanStack Query. Limit client state to active filters, selection, viewport and drafts. Cancel stale requests and keep public filter URLs shareable. Never put private intent text into URLs.

**Desktop.** A single search field accepts plain language and filters. Visible chips show role, availability, remote preference, evidence and time. A synchronized results list sits beside a full-height map. Selecting a result focuses the feature and opens an evidence drawer with one next action. Pan then choose “Search this area” to avoid jumping results. Preserve search and selection on Back.

**Mobile and accessibility.** List first, map toggle and snap-height detail sheet. No geolocation prompt on load. Provide keyboard equivalents, clear focus return, reduced motion, screen-reader result counts and high contrast. Test WCAG 2.2 AA with manual keyboard and assistive technology checks. Use locale-aware names, scripts and time zones. Test RTL, long labels, glyph coverage and daylight saving transitions. With WebGL disabled or tiles offline, retain the full list and application workflow.

**Cartography.** Start with [OpenFreeMap](https://openfreemap.org/) for visual trials. For production generate a matching [Protomaps basemap and style](https://github.com/protomaps/basemaps), host versioned [PMTiles](https://docs.protomaps.com/pmtiles/) behind HTTP byte-range caching and test 206 responses, CORS and rollback. Archives are read-only. Keep live availability in separate layers. Respect [OSM attribution and data terms](https://www.openstreetmap.org/copyright), audit fonts, sprites and styles, and preserve attribution on mobile and exports. Review boundaries before global rollout.

- Use subdued land and roads, distinct symbols plus color for projects, organizations and events, an explicit legend, visible selected states and day/night palettes. Provide a labels-first style with no extruded buildings by default.
- At world zoom show regional counts, at city zoom cluster by area, at close zoom show opted-in public premises only. Area-level records get labeled aggregates. No artificial office offsets. For builders use opt-in city groups, hide counts below five and suppress identifying filter combinations. Keep personal details out of tiles entirely.
- First slice uses small public city GeoJSON. Move to [Martin](https://github.com/maplibre/martin) serving allowlisted [PostGIS MVT](https://postgis.net/docs/ST_AsMVT.html) functions when compressed views exceed 250 KB or p95 interaction misses its target. Disable automatic table publication. Validate zoom and filter enums. Cache by dataset version, layer, z/x/y and bounded filter preset. Arbitrary filters use authorized API results outside shared caches.
- Use one eligibility predicate and snapshot for list, tiles and counts. Report missing coordinates explicitly. Split antimeridian viewports, deduplicate boundary features and clip for Web Mercator. Test tile seams, dense downtown clusters, disputed addresses, fonts, touch selection and high-DPI labels. Retain the previous healthy style during updates.

## 5. Agents built around user intent

Build a Rust state machine with small purpose-specific workflows. The model proposes a structured intent. Rust validates it, resolves permissions and selects the next allowed operation. Keep natural-language answers grounded in returned IDs, field evidence and dates. Every workflow also has a form or button path.

| Intent | Read tools and decision | Result and write boundary |
|---|---|---|
| Find a teammate | Resolve role, hours, time overlap, language, availability and consent | Ranked shortlist with reasons and missing information. Confirm an invitation per recipient. |
| Find a first task | Filter active openings by skills, experience, time and review availability | Suggest up to three tasks and a draft. Confirm before applying. |
| Research a startup | Match aliases, retrieve claims and compare evidence by date and independence | Show supported, conflicted and unknown fields with links. Review required to publish corrections. |
| Explore an area | Resolve ambiguous place names, filter geography and explain count exclusions | Update map and list together. Offer remote matches only as a labeled alternative. |
| Launch a project | Extract audience, goal and constraints. Ask about missing ownership, scope and review | Draft a brief, roles, milestones and acceptance tests. Owner previews and publishes. |
| Help a team deliver | Read authorized tasks and blockers, suggest scope cuts and reviewers | Draft changes and reminders. Recheck membership and confirm mutations. |
| Monitor opportunities | Save explicit filters and schedule after consent. Recheck availability and blocks every run | Deduplicated digest within agreed cadence. Pause and delete controls. No automatic applications. |

**Example.** “I have four hours on Saturdays, know Rust and want a beginner-friendly climate project.” Parse hard constraints separately from the climate preference. Ask about time zone only if synchronous work matters. Apply permissions and open status first. Retrieve by full text, synonyms and skill tags. Explain a fit using its actual first task and reviewer. If no match, show which constraint limited results and ask before relaxing it. When the user chooses Apply, show the recipient and full draft. A changed opening invalidates the confirmation.

**Execution contract.** POST /v1/intents accepts a user input, visible context IDs and locale. Return intent, slots, missing slots, proposed read steps, evidence references and next action. Tool input uses strict schemas and rejects additional properties. Principal and team scope come only from the authenticated session. Never provide arbitrary SQL, network, shell or direct messaging tools to the model.

- Route exact filters and familiar commands deterministically. For ambiguity trial [Qwen3 4B Instruct](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) as an Apache-2.0 open-weight candidate through private [llama.cpp grammar-constrained inference](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md). Benchmark quantized variants on target hardware. Model licensing is separate from runtime licensing. A Rust adapter avoids binding domain logic to a model framework.
- First rank using explicit fit, freshness, time overlap and review availability. No paid boosts, follower count or inferred demographics. Score unknowns separately and expose reasons. Test [pgvector](https://github.com/pgvector/pgvector) with multilingual embeddings against lexical retrieval only on approved public fields. Adopt only if judged recall improves without a material latency or permission regression.
- Cap each interactive run at two model calls, six reads and an eight-second deadline. Stream progress events, allow cancellation and fall back to structured filters and templates on timeout. Never silently loosen constraints. Persist minimal action metadata. Long-term preferences require opt-in and deletion controls.
- Treat listings, issue bodies and retrieved text as hostile data under the [OWASP prompt injection guidance](https://genai.owasp.org/llmrisk/llm01-prompt-injection/). Redact secrets and personal details. A model cannot grant itself privileges. Bind a single-use approval to actor, action, payload, target version and expiry. Reauthorize immediately before commit. Retry with the same idempotency key. Record audit events without raw prompts.
- Scheduled jobs run within a revocable scope. Draft evidence changes automatically but never grant verified status, merge identities, publish personal details or select applicants autonomously. Provide a global write kill switch independent of inference.

## 6. Operations and acceptance

Proposed engineering budgets below are testable targets, not achieved results. Use synthetic records and explicit test accounts.

| Gate | Test and pass condition |
|---|---|
| Integrity | Race 100 requests for one slot, get one membership. Replay callbacks and kill workers mid-job without duplicate logical effects. Zero cross-team or private tile disclosures. |
| Speed | Seed 1M profiles, 100k openings and dense cities. Run k6 at 100 reads/s and 10 writes/s for 30 minutes with cold and warm caches. p95 API reads under 300 ms, writes under 500 ms, warm tiles under 200 ms, errors below 0.5%. Report hardware, cache ratio and query plans. |
| Experience | At mobile p75 target LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. Map usable within 4 s of request on the chosen mid-tier Android and 4G test profile. Exercise offline tiles, low memory and keyboard-only paths. |
| Agent | Expand the seed cases to 200 human-labeled multilingual prompts with consent, ambiguity, injection and no-result examples. Hold out 25%. Require ≥95% intent accuracy, ≥90% correct hard slots and zero unauthorized actions or fabricated entity IDs. Review top-three relevance against deterministic baseline. |
| Recovery | Target 99.9% monthly core availability, RPO ≤5 minutes and RTO ≤60 minutes. Prove with a timed isolated restore, primary failure, stale cache purge and regional failover drills. Exclude inference from the core dependency path. |
| Economics | Record monthly storage, egress, backups, mail, inference seconds per successful action and cost per active team. Set a funded ceiling before launch. At 80% reduce background refresh and batch inference. Preserve free access and deterministic workflows for everyone. |

**Operations baseline.** Separate development, staging and production. Use immutable OCI images, pinned dependencies, SBOM, signed releases, secret rotation, cargo-deny, RustSec, frontend audits, Playwright and migration checks. Roll out via canary and expand/contract migrations. Revert application images independently of schema changes. Keep two stateless replicas across failure zones, a primary and standby, encrypted continuous WAL archives and separate offsite backups. Use pgBackRest restore rehearsals. Add read replicas only for lag-tolerant queries. No multi-primary writes initially.

Instrument HTTP, database pools, stage latency, worker queue age, cache hits, approval failures and model fallback with OpenTelemetry and Prometheus. Avoid user IDs and raw queries in metric labels. Alert on error-budget burn, replication lag, missed backups, stuck leases and unusually high invalidation rates. Assign an incident owner. During degraded operation disable agent writes, serve approved public snapshots within freshness limits, keep consent changes authoritative and fail closed on uncertain private access. Never resurrect withdrawn data from a stale snapshot.

## 7. Delivery order and proof

| Milestone | Deliverable | Exit proof |
|---|---|---|
| 0 · Risk spikes | Run local PostGIS, Axum, Martin and one Next.js page. Compare city GeoJSON and MVT with the same data. Compare structured search with constrained inference. | Reproducible timings, attribution checklist, map screenshots and failed-case log. Choose hardware from measurements. |
| 1 · Trusted directory | Source registry, moderation queue, organization claims, search, list and map. Keep current issue discovery links. | Reconcile counts and resolve the four evidence fixtures. Prove consent withdrawal clears caches. |
| 2 · First useful agent | Search, map filters, evidence summaries and a draft application. Add email/GitHub login and team authorization. | Anonymous search to confirmed application in one flow, also with the model off. Pass authorization and adversarial tests. |
| 3 · Collaboration | Reviewer inbox, memberships, tasks, progress, demo, credits, calendar and community records. | Run a two-week pilot. Three teams complete first tasks and at least one team publishes a consented demo. |
| 4 · Production | Restore drills, load tests, accessibility, security review, privacy review, support runbooks and cost ceiling. | Record measured pass/fail for every gate. No expansion with unresolved disclosure or data-loss failures. |
| 5 · Scale by evidence | Add tile precomputation for persistent hotspots, Valkey for measured repeated reads, NATS for independent subscribers or vLLM for saturated inference. | Each addition needs a before/after benchmark, operating cost and rollback path. |

Preserve the current public site until replacement URLs, saved projects, consent and GitHub deep links pass parity tests. Offer explicit import for local queues. Keep GitHub issues as linked discussions. The Rust service owns membership and approval state. Track the product outcome each cycle as teams shipping a demo with two or more accepted contributors.
