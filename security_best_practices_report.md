# Security by design | Build4Real

**Executive summary.** The highest design risks are unauthorized disclosure across teams, unwanted agent actions and inference of personal location. Production approval requires demonstrated controls, ownership and recovery evidence. This is a threat model of the proposed system. No live vulnerabilities or implementation fixes are asserted.

Scope includes Next.js, React, public maps, Rust API and worker, Keycloak, PostgreSQL, object storage, GitHub integration, CI, model runtime and processors. Use [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) Level 2 as a proposed web verification baseline, with stronger review for identity, admin and sensitive data flows. Map AI cases to [OWASP GenAI risks](https://genai.owasp.org/llm-top-10/) and privacy operations to the [India playbook](India-privacy.md). Pin the standard version at implementation. The local security skill covers the web stack. Rust controls below require project-specific verification.

## Trust boundaries and prioritized risks

Threat-model each data flow at design review. Record origin, destination, asset, purpose, authentication, policy check, retention and abuse response. Review spoofing, tampering, repudiation, disclosure, denial of service, privilege escalation, linkability and unwanted identification. Severity here reflects potential impact before controls.

| ID | Priority and exposure | Prevent, detect and recover |
|---|---|---|
| S01 | Critical · Tenant confusion can disclose private applications and contact details. | Default deny per object, relationship and field. Derive tenant from verified context. Force SQL row policies and use non-owner roles. Audit denied reads. Revoke sessions and quarantine affected exports. |
| S02 | Critical · An overprivileged agent can disclose records or send unauthorized messages. | External policy gateway, strict tools, approval binding and reauthorization. Alarm on unusual fan-out. Disable writes independently of search. |
| S03 | Critical · A leaked deployment credential can compromise every user. | Short-lived CI identity, isolated deployment jobs, protected approvals and signed artifacts. Inventory secret use, rotate and revert to a known good image. |
| S04 | High · Map data can reveal a person's home or team. | Approved aggregate tables, no raw coordinates for builders, no identifying vector properties. Inspect decoded tiles, adjacent zooms and reverse filters. Withdraw unsafe layers globally. |
| S05 | High · Stored content and generated text can compromise clients. | Escape plain text, sanitize approved Markdown, constrain URLs and disallow active embeds. Inspect CSP reports and quarantine unsafe content. |
| S06 | High · Imported URLs and attachments cross the network trust boundary. | Isolated fetch and scan workers with egress controls. Private quarantine until checks pass. Revoke links, remove stale files and notify reviewers. |
| S07 | High · Duplicate events or changed scope can repeat a sensitive action. | Versioned commands, unique receipts and actor-bound approvals. Reconcile ambiguous delivery and stop automatic retries. |
| S08 | High · Training, telemetry or backups can retain withdrawn records. | Purpose restrictions, minimal instrumentation, deletion manifest and processor evidence. Quarantine restored data until suppression checks pass. |
| S09 | High · Bulk search and model overload can block legitimate work. | Bound result and payload sizes, cost-weighted quotas and queue isolation. Shed enrichment first. Keep privacy requests and incident channels available. |
| S10 | High · False company claims can redirect builders to unrelated sites. | Domain control plus independent evidence, source freshness, recheck changed hosts, reviewer disputes and rollback. |

## Required implementation controls

**Identity and authorization.** OIDC authorization code with PKCE, validate issuer, audience, expiry, state and nonce via maintained libraries. Short server sessions, rotation after login or role change, revocation on recovery and secure HttpOnly SameSite cookies. No tokens in local storage. Require phishing-resistant MFA for privileged staff, step-up for exports and identity linking, and time-limited audited emergency access. Support has no default access to application contents. Review high-risk grants regularly.

**Web edge.** Authenticate every Route Handler, Server Action and API command independently. Treat incoming IDs as untrusted. Use exact allowed origins, anti-CSRF tokens and Origin checks on cookie writes. Reject untrusted forwarded headers and redirect destinations. Pass minimal DTOs to client components. No secrets in browser configuration. Use private no-store responses for personalized content. Avoid unsafe HTML in React, map popups, SVG and AI text. Stage a nonce-based CSP in report-only mode, then enforce with explicit map workers, tile sources and frame restrictions. Apply nosniff and restrictive referrer and permission policies. Avoid third-party trackers.

**Rust and persistence.** Disable unsafe code in first-party crates by default. Review exceptions. Use typed validation, bounded pagination and request sizes, parameterized SQL, static sort and spatial function allowlists, statement deadlines and bounded connection pools. Isolate blocking work from async executors. No production debug responses. Use opaque IDs and membership checks. Separate migration, service, analytics and tile roles. Encrypt traffic, disks, exports and backups with managed key lifecycle and separate key administration. Exercise key rotation and recovery.

**Imports and collaboration.** Validate GitHub webhook signatures against the raw body with the provider-supported verification method, reject duplicate delivery IDs and verify installation scope. Limit repository grants. Keep imported repositories as data and never execute uploaded code in application workers. Constrain outbound fetches to approved destinations with DNS and redirect revalidation, network isolation and byte/time limits. Validate actual media type, decode and re-encode images, strip metadata, scan uploads, randomize keys and isolate downloads on a separate origin. Reject active content or serve as attachment. Audit signed URL issuance and expiry.

**AI and operations.** No secrets in prompts, user text in trace labels or raw content in incident dashboards. Separate model network from identity and database networks. Disable unrestricted egress, remote executable model code and unreviewed plugins. Hash model artifacts and pin templates. Restrict retrieval before ranking and after tool execution. Treat tool output as untrusted. Apply output policy before rendering. Global stop switches for publishing, exports, agents and ingestion remain accessible through a separate privileged control path.

**Release process.** Pin Rust and JS toolchains and dependencies. Protect reviews and branches, isolate untrusted pull-request builds, run secret scanning, RustSec, cargo-deny, JS dependency checks, static checks, test fixtures and image scanning. Produce an SBOM, provenance and signed release. Use nonroot containers, dropped capabilities, read-only filesystems where possible, resource limits and private service networks. Test signed rollback and database compatibility. Require named risk acceptance with expiry for exceptions. Block release on unresolved critical risks, unauthorized access or missing recovery proof.

## Evidence record

For every check in [the release register](release-checks.csv) attach build hash, environment, sanitized inputs, observed outcome, reviewer and timestamp. Repeat affected checks after schema, provider, model or policy changes. A passing happy path cannot establish denial behavior. Conduct an authorized independent review before opening sensitive workflows to the public. On suspected exposure use the separate [incident clocks](India-privacy.md#incident-clocks).
