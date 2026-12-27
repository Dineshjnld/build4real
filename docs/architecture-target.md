# Target architecture

Updated 2026-12-27. This is a staged target, not a description of deployed services. It preserves the working browser application and Rust/Postgres core, keeps Render as the host preference, and defers Cloud Run and Kubernetes.

## Target shape

```mermaid
flowchart LR
    Browser[Browser: accessible ES modules, Web Workers, local agent UI]
    Static[Render static CDN: public read-only shell and snapshots]
    API[Rust Axum API: identity validation, authorization, transactions]
    DB[(Managed TLS PostgreSQL: authoritative user and product state)]
    Identity[Open source OIDC provider: authentik candidate]
    Python[Private Python agent and ingestion worker]
    LLM[Optional provider or separately budgeted model proxy]
    Feeds[Approved public publishers and GitHub APIs]

    Browser --> Static
    Browser --> API
    Browser -. explicit disclosure and scoped context .-> LLM
    API --> DB
    API --> Identity
    API --> Python
    Python --> DB
    Python --> Feeds
```

The diagram shows intended trust boundaries. It does not mean authentik, a hosted Python service, or a managed database is currently provisioned. The root `render.yaml` defines the static site and Docker API service, but no database resource; PostgreSQL, secrets and deployed behavior still require separate configuration and verification.

## Responsibility boundaries

### Browser

- Keep the current ES-module application and incremental design system. Do not replace it with a framework solely for fashion.
- Use Workers for public search and expensive local computation. Public static mode remains read-only and usable without login, Python, PostgreSQL or paid AI.
- Keep UI state and in-flight turn events bounded. Show provider destination and data disclosure before remote model calls. Present agent writes as proposals and require user review before execution.
- Keep source content, public snapshots and render-time manifests cacheable; keep session and user-specific API responses `no-store`.

### Rust product API

- Keep Axum/SQLx as the product's authoritative API, authorization and transaction boundary.
- Validate typed requests, identity/organization membership, current ownership, revision and action permissions server-side. Browser agent output is never a credential or authorization claim.
- Verify an OIDC access token from the identity provider once permanent identities are approved. Map immutable issuer/subject pairs to an internal profile UUID; keep product relationships attached to that stable internal ID.
- Use restricted database roles and additive versioned migrations. The app role does not own schema, ingest public feeds or perform moderation.
- Make state-changing work idempotent at the database boundary. Persist consequential action approvals/receipts before enabling retries across app instances.

### PostgreSQL and data

- Use an external managed PostgreSQL service with TLS, private networking when available, paid durable storage, monitored connection limits, documented recovery objectives and rehearsed backups/restores.
- Keep user profiles, identities, project/referral relationships, preferences and auditable consent in PostgreSQL. Use migrations, constraints, foreign keys and transaction-level ownership checks as the source of truth.
- Store uploaded documents and images in object storage if the feature is introduced; store only metadata and ownership in Postgres. Do not use the container filesystem as durable user storage.
- Add a queue, cache, search index or vector store only after a measured bottleneck and a specific recovery/consistency design justify the extra service.

### Python workflows and feeds

- Keep Python for deterministic data normalization, ingestion, evaluation and optional agent orchestration. Do not make a Python framework a runtime dependency for local deterministic routes.
- In production, put any Python service on a private network behind authenticated Rust-issued, short-lived service credentials. Validate schema and caller identity; apply request, time, concurrency and provider budgets. It must not expose the local loopback service as a public internet endpoint.
- Feed refreshes write through a separate restricted role or a queue/ingest path. Keep the last good catalog when sources fail. Track freshness and importer errors without logging user data.
- The current Rust scheduler already claims one due owner inside a transaction with `FOR NO KEY UPDATE ... SKIP LOCKED`. Keep that database coordination and verify it under a multi-replica load test. If work is moved outside the transaction or becomes long-running, add durable job IDs/leases, idempotent updates and bounded retry before allowing replicas to process it. Do not allow replicas to execute the same external side effect.

### Identity and agent providers

- Keep current passkeys only for fictional seven-day demo profiles until permanent-account data policy and recovery are decided.
- For a permanent-account stage, authentik is the current OIDC/passkey candidate. Run it separately, verify the free/open feature boundary and support/recovery flow, then authenticate Rust as an OIDC relying party. Keep external login credentials and secrets out of this repository.
- Use provider BYOK where practical. Publisher-funded inference is a separate product and spend decision; add global tenant/provider budgets, billing alerts, cancellation, redaction and outage behavior before enabling it.
- MCP and third-party agent links stay explicitly disclosed, least-privilege, schema-validated and separately consented. Remote agent results are untrusted input.

## Staged path

1. **Local foundation (current):** preserve static demo, restricted local database roles, ordered migrations, passkey demo, deterministic search and bounded agent runtime. Finish Rust build verification and document actual route contracts.
2. **Staging durability:** provision a separate paid TLS PostgreSQL instance; apply migrations with the operator role; run the app as `b4r_app`; test backup/restore, pool saturation, startup role checks and deployment rollback. No permanent users yet.
3. **Permanent identity:** finalize account lifecycle, export/deletion, recovery and retention. Stage an OIDC provider, identity-to-profile mapping, session revocation and safe linking. Prove migration and account isolation with synthetic profiles.
4. **Agent operation:** move only workflows that need server execution to a private worker; add distributed idempotency and global rate/spend controls. Keep deterministic routes available when providers fail.
5. **Measured scaling:** collect privacy-safe latency, request, DB pool, worker and provider metrics. Increase instance or DB size only from measured bottlenecks. Evaluate separate search, cache or queue infrastructure only after those measurements.

## Decisions that remain open

- Which managed Postgres provider and plan satisfies cost, private networking and restore requirements.
- Permanent identity and email delivery configuration; authentik remains a recommendation, not a deployed choice.
- Which private agent workflows are required in the first hosted product and their per-user execution budgets.
- Data retention and export policy for moderation reports, messages, agent notes and evidence.
- Capacity targets and workload profiles. DAU alone does not specify request rate, payload size, connection demand or model spend.
- Observability and incident ownership. Keep prompts, private notes, evidence, credentials and raw tool outputs out of routine logs.

See [current architecture](architecture-current.md), [technology decisions](technology-decisions.md), [database setup](database.md), [agent communication](agent-communication.md) and [production readiness](production-readiness.md) for the source evidence and gates.
