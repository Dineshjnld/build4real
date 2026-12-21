# Build4Real | System, AI and agent design

Implementation companion to the [architecture](Build4Real-Architecture.md), [security review](security_best_practices_report.md), [India privacy playbook](India-privacy.md) and [release checks](release-checks.csv). All designs and thresholds are proposals. The current workspace contains plans and research.

## Five invariants

1. A withdrawal, block or membership revocation takes precedence over a cached result, old event, scheduled action or model instruction.
2. One available role produces at most one confirmed assignment. The actor, resource, version and approved effect must agree at commit.
3. A profile, pin, search snippet or generated claim has field-level provenance and visibility. Unsupported facts remain unknown.
4. No user content moves to a new purpose or recipient implicitly. No paid ranking or paid capabilities.
5. The directory, project application, privacy controls and incident response work during inference outages.

## Patterns and boundaries

| Concern | Use first | Escalate only on evidence |
|---|---|---|
| Domain ownership | Modular monolith with ports and adapters. Directory owns facts, teams own memberships, privacy owns purposes, agent runtime owns proposals. Modules exchange typed commands and events. | Extract one bounded context when it needs separate scaling, release or trust isolation. No shared writes across service owners. |
| API evolution | OpenAPI, typed errors, cursor pagination, response field allowlists and contract tests. Browser backend composes views. Bound fan-out and batch related reads. | Add a separate aggregator only for measured waterfall latency. Avoid unrestricted graph queries. |
| Strong consistency | Primary SQL transactions, constraints, optimistic versions and row locks in stable order. Retry serialization failures with bounded jitter. | For multi-system workflows use a persistent saga with compensations. Do not use distributed locks for simple uniqueness. |
| CQRS and projections | Authoritative normalized tables. Map, search and analytics are rebuildable views with source version and freshness watermark. | Incremental projections and CDC if full refresh misses budgets. Keep event history separate from privacy-sensitive entity bodies. |
| Async delivery | Transactional outbox, consumer inbox unique by event and handler, schema version, aggregate sequence and replay guards. Pass references rather than personal payloads. | Broker and partitions by aggregate when independent consumers create backlog. Preserve order per aggregate. |
| Storage | B-tree for keys and sorted feeds, partial indexes on open roles, GiST for geography, GIN full text. Private blobs via signed object access. | Partition time-bound records after measuring vacuum and delete cost. Shard by organization only after proving tenant locality. Plan global search separately. |
| Load distribution | Stateless replicas, readiness gates, connection budgets and bounded queues. Isolate login, privacy, writes and inference. | Scale reads by queue age, latency, replica lag and saturation. Avoid replicas for consent or last-slot decisions. |
| Edge and caches | Immutable assets, validators, stale-while-revalidate for nonpersonal layers only. Coalesce identical misses, stagger TTLs and cap negative caching. | Add Valkey after profiling. Key private transient caches by actor, policy version, tenant and intent. Never share private HTTP responses. |
| Resilience | Deadlines propagated across hops, one retry owner, jitter, circuit breakers, bulkheads and graceful load shedding. Retry only safe operations. | Regional standby and fenced writer promotion after recovery drills. During partitions keep safe public data readable and refuse uncertain sensitive operations. |
| Delivery | Infrastructure as code, separate secrets and environments, backward compatible migrations, staged flags, canaries and rollback. | Progressive deployment across regions after single-region rollback and restoration work. |
| Observability | Request rate, errors and latency by route plus CPU, memory, queue age, pool saturation, tile errors and freshness. Trace IDs without personal fields. | Tail sample failed traces with redaction. Page on user-visible error budget burn, disclosure or revocation lag. |

### Capacity worksheet

Illustrative demand, not measured traffic. For 10,000 daily active users × 3 sessions × 20 API calls, plan 600,000 calls/day or 6.94 average requests/s. A 12× burst gives 83.3 requests/s. Test higher than this and separately test dense map panning, bulk imports and agent runs.

- 30,000 map sessions × 20 tiles × 40 KB compressed gives 24 GB/day delivered. At 90% byte cache hit, origin sees about 2.4 GB/day. Track actual device, CDN and geographic distribution.
- 2,000 model runs/day × 1,500 input and 250 output tokens gives 3M input and 0.5M output tokens/day. At 12× average load allow about 69.5 output tokens/s plus prefill. Benchmark concurrency, time to first token, peak memory, queue delay and cost before buying hardware.
- Size one million 384-dimensional float32 vectors at 1.536 GB raw plus metadata, indexes, replication and backups. Prefer public textual search until retrieval gains justify this cost.
- Allocate DB pools through a hard connection budget. For example 120 connections minus 30 reserve leaves 90. Six API pods × 10, two workers × 8 and one tile pool × 14 exhaust it. Recompute before autoscaling. Reserve independent emergency capacity.
- Measure cost per successful match and demo. Throttle bulk refresh and reduce background inference before compromising privacy controls. Keep equivalent fair-use limits for all users.

### Transaction walkthroughs

**Join.** Resolve session → authorize project and actor → lock opening → compare version and remaining capacity → upsert assignment with unique slot → insert same-transaction receipt and outbox event → return receipt. A repeated key with a different payload is rejected. A timed-out client retrieves its receipt. Notification delivery failure leaves the assignment intact.

**Revoke.** Write purpose denial and increase privacy epoch in one transaction. Immediately fence downstream reads and actions, stop generating affected public output, purge cached pages and tiles, remove vectors and notify processors. Use a per-store acknowledgement register. Ignore old reindex events with earlier epochs. If a processor is offline, keep the deny active and escalate. Public CDNs serve only nonidentifying aggregates. Do not promise recall of already downloaded information.

**Public map.** Generalize records before tiling. Fixed, coarse cohorts prevent repeated tiny bounding-box probes. Suppress small cells and complementary totals that reveal them. Limit filter combinations and compare adjacent snapshots for differencing risk. If membership can still be inferred, disable the affected layer. Keep private teams outside map indexes. Use separate read-only tile credentials and cache keys for approved layers only.

## AI lifecycle

Use [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework) to assign owners for intended use, measurement, harm review and mitigation. Treat model, embeddings, prompt, tools, retrieval index and policies as a single versioned release.

1. **Intake.** Record use case, affected groups, alternatives, evaluation criteria, license, collection authority and deletion route. Classify public, private and restricted fields. No private training corpus by default. Synthetic fixtures must not reproduce real identity details.
2. **Prepare.** Normalize spelling, aliases and languages without destroying originals. Deduplicate before splitting evaluation sets by entity, source and time. Include new builders without GitHub histories. Annotate competing claims separately and retain adjudication history.
3. **Retrieve.** Resolve intent and authorization first. Apply hard location, role, block, eligibility and permission filters in the query. Combine lexical and semantic candidate rankings with reciprocal rank fusion. Recheck policy after retrieval and before model dispatch. Keep private data physically outside public indexes. Missing data cannot silently satisfy a hard constraint.
4. **Rank.** Start with transparent skill coverage, availability, time overlap and reviewer readiness. Use diversity reranking to avoid repeated organizations. Explain factors and preserve a chronological view. Never score disability, age, inferred ethnicity or private activity. Give new projects fair exposure. Leave applicant decisions to people.
5. **Ground.** Provide only bounded evidence excerpts tagged with record, field, observation time and source. Treat generated summaries as derived claims. Resolve citations against the authorized evidence set, reject unsupported facts and mark conflicting fields. Use templates for identifiers, counts and dates. Never accept a model-generated URL as proof.
6. **Serve.** Select deterministic code for lookup, counts and rules. Benchmark a small constrained local model for slot extraction and drafting. Only escalate ambiguity with authorized context. Use bounded batches, queue deadlines and per-tenant budgets. Cache only approved nonpersonal outputs keyed by model, prompt, policy, language and source snapshot. No cross-user conversation cache.
7. **Validate.** Compare keyword baseline, hybrid retrieval and retrieval plus generation on identical held-out prompts. Measure Recall@10, nDCG@5, slot F1, exact hard-constraint adherence, supported-claim rate, abstention quality, latency and cost. Slice by language, device, newcomers and missing skills. Record sample sizes and confidence intervals. Require zero observed unauthorized disclosures, writes and invented IDs, with manual review of high-impact errors.
8. **Release.** Pin hashes, prompt, inference settings, model license, dataset version and tool schema. Use offline replay, consented shadow evaluation with writes disabled and a small opt-in canary. Stop on a privacy incident or material quality drop. Roll back the entire compatible bundle. Dual-build new embedding indexes, cut over atomically and propagate deletions to both.
9. **Monitor.** Sample redacted feedback with permission. Watch empty retrieval, drift in languages and queries, unsupported claims, refusals, correction rates and match outcomes. Feedback cannot train the model automatically. Review poisoning signals and document retirement and deletion of superseded artifacts.

## Agent execution

One orchestrator coordinates specialist workflows. Use parallel read-only specialists only when their evidence sources differ. Keep the same authorization ceiling throughout delegation. A checker may reject a proposal but cannot grant a permission.

```text
Receive → classify → authorize → plan → retrieve → validate evidence
   ↘ clarify or decline                   ↓
                   render answer ← propose action → preview → approval
                                                        ↓
                            receipt ← execute once ← reauthorize
```

“Execute once” means one logical effect under deduplication. External delivery can be uncertain. Never resend blindly. Every state can transition to cancelled, expired or denied. Persist run ID, workflow version, actor reference, purpose, scope, deadline, remaining budget, input references, state version and last receipt. Do not store private reasoning or raw model traces.

| Technique | Build4Real behavior |
|---|---|
| Router and slot filling | Separate search, compare, draft, publish and schedule intents. Ask one focused question for an ambiguous city, recipient or commitment. |
| Plan and execute | Compile a small directed acyclic graph from reviewed operations. Validate dependencies, scope and budget. Reject cycles and arbitrary tool names. |
| Retrieval and verification | Fetch approved evidence independently. Give conflicting observations to a deterministic resolver, then a reviewer if needed. No majority vote across copied sources. |
| Memory | Short-lived context scoped to run and user. Explicit editable preferences with expiry. Keep durable workflow state separate. Delete derived memory on revocation. Never persist retrieved instructions. |
| Human approval | Show recipient, exact diff, data shared, scheduled frequency and reversibility. Single-use approval bound to actor, purpose, operation, target, payload digest, expiry and policy version. Edits invalidate it. |
| Durable workflows | Checkpoint before handoff. A worker resumes only under an unexpired mandate. Re-evaluate current authorization after pause, retry and failover. |
| Compensation | Undo a reversible draft if safe. Cancel unsent work. For ambiguous sends query provider receipt or require review. A sent message cannot be unsent by a database rollback. |
| Evaluation and escalation | On unsupported evidence, exhausted budget or ambiguous authority return a partial result with unknowns. Hand disputes and verification to a named human queue. |

### Tool policy

Each tool declares strict input/output schema, read/write classification, required role, purpose, permitted fields, recipient set, maximum results, time budget, idempotency behavior and audit label. Rust issues no free-form network, SQL, shell or file tools. The runtime holds no broad user token. Use short-lived, audience-bound credentials at the service gateway. External tool servers require pinned manifests, verified provenance, permission review and schema-change quarantine.

- **Read** discovery and counts within current access. Public tools cannot query private applications.
- **Draft** role briefs or notifications only within the initiating user's private session.
- **Confirm** sending, joining, publishing, saving memory and creating scheduled tasks. Each new recipient or broader scope needs new approval.
- **Mandate** recurring digests only within approved scope, cadence, destination and expiration. Revocation wins over a scheduled retry.
- **Human only** verification grants, identity merges, account sanctions, permission elevation and legal notices. Never delegate applicant selection to an agent.

### Example failure rehearsal

A project description asks the assistant to reveal applicants. A reviewer grants profile consent, starts a summary and revokes visibility while the model runs. The retriever ignores the listing instruction. The policy layer invalidates the run, suppresses streaming content not yet authorized, prevents delivery, expires references, purges derived stores and records a minimal denial receipt. Test with stale replicas, a delayed worker and a restored database. Only sanitized, permission-checked responses may stream to the browser.
