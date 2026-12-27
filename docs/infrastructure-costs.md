# Infrastructure cost model

Updated 2026-12-27. Prices below are public list prices checked against provider pages on this date. They are planning estimates, not a quote, measured usage, capacity guarantee or bill. Render remains the preferred host; Cloud Run and Kubernetes are excluded.

## Current Render price inputs

| Resource | Public price used in this model |
| --- | ---: |
| Render static site | $0 compute. Hobby includes 5 GB monthly outbound bandwidth and 500 build minutes per workspace; additional bandwidth is $0.15/GB and build time $5/1,000 minutes. |
| Render Hobby workspace | $0/month; 5 GB outbound included. |
| Render Pro workspace | $25/month; 25 GB outbound included. |
| Render web service | 0.5 CPU / 512 MB: $7/month; 1 CPU / 2 GB: $25; 2 CPU / 4 GB: $85; 4 CPU / 8 GB: $175. |
| Render Postgres | 0.1 CPU / 256 MB: $6/month; 0.5 CPU / 1 GB: $19; 2 CPU / 4 GB: $75; 2 CPU / 8 GB: $100; 16 CPU / 64 GB: $800. |
| Render Postgres storage | $0.30/GB-month. Five GB adds $1.50/month. |
| Render web/static outbound over allowance | $0.15/GB. Workspace allowance is shared across eligible services. |

Sources: [Render pricing](https://render.com/pricing), [Render static hosting and workspace allowances](https://render.com/hosting/static-sites), [Render Postgres hosting and storage](https://render.com/hosting/postgresql).

Render's free PostgreSQL is for prototypes: 1 GB storage, expires after 30 days, then has a 14-day upgrade window before deletion. Free web services can spin down after 15 idle minutes and have ephemeral filesystems. They are not a production persistence plan. See [Render's free service limits](https://render.com/docs/free).

## Illustrative Render scenarios

The table assumes the existing static site, one always-on API for early stages, and separately provisioned Postgres. At higher stages it assumes additional API replicas and a larger DB as an example shape, not a sizing recommendation. Egress assumes 0.25 GB per daily active user per month and charges only traffic above the workspace allowance. This usage assumption is unmeasured. Static asset cache behavior, API response sizes and actual visit frequency could move the bill substantially.

| Scale label | Illustrative API | Illustrative DB | Egress model | Approx monthly total |
| --- | --- | --- | ---: | ---: |
| Development, static only | No hosted API | No hosted DB | within Hobby allowance | **$0** hosting compute |
| Early beta | 1 × 512 MB: $7 | 256 MB: $6 + 5 GB: $1.50 | Up to 5 GB on Hobby | **$14.50** |
| 100 DAU | 1 × 0.5 CPU / 512 MB: $7 | 256 MB: $6 + 5 GB: $1.50 | 25 GB total; $3 over Hobby 5 GB | **$17.50** |
| 1,000 DAU | 1 × 1 CPU / 2 GB: $25 | 1 GB: $19 + 20 GB: $6 | 250 GB total; $36.75 over Hobby 5 GB | **$86.75** |
| 10,000 DAU | 2 × 2 CPU / 4 GB: $170 | 2 CPU / 4 GB: $75 + 50 GB: $15 | 2,500 GB total; $371.25 over Pro 25 GB, plus $25 Pro workspace | **$656.25** |
| 100,000 DAU | 8 × 4 CPU / 8 GB: $1,400 | 16 CPU / 64 GB: $800 + 200 GB: $60 | 25,000 GB total; $3,746.25 over Pro 25 GB, plus $25 Pro workspace | **$6,031.25** |

Formula: API instance count × listed instance price + DB instance price + provisioned storage × $0.30 + `max(0, modeled GB - included workspace GB) × $0.15` + workspace fee if Pro is assumed. Static hosting compute is $0. Build minutes, optional services, taxes, email, domains, backups beyond plan allowance, model APIs, and any provider overages are excluded. At the largest case, bandwidth dominates; optimize and measure cacheable payloads before choosing compute.

The table must not be read as proof that the listed shapes support the stated DAU. No hosted load test exists. Real sizing requires request-rate, concurrency, response-size, query, connection-pool and cache measurements. The current Rust pool allows up to 12 DB connections per process, so replica count must also fit the DB plan's connection limit.

## Database alternatives

- **Neon** offers a $0 Free plan with 100 CU-hours per project, 1 GB storage per project (20 GB account-wide), 5 GB egress per project, and compute scale-to-zero after five idle minutes. Paid Launch is usage based: $0.106/CU-hour and $0.35/GB-month; Scale compute is $0.222/CU-hour. This can lower idle database spend, but cold starts, per-project caps, network egress and production support/features need a workload-specific review. See [Neon plan limits and rates](https://neon.com/docs/introduction/plans).
- **Supabase** Free includes 500 MB database storage and up to two active free projects; projects pause after a week of inactivity. The paid Pro plan is $25/month and includes $10 compute credit, 8 GB disk, 250 GB egress and daily backups retained for seven days according to its database-only guide. Additional compute is billed hourly. See [Supabase compute and disk](https://supabase.com/docs/guides/platform/compute-and-disk) and [database-only project pricing](https://supabase.com/kb/faqs/platform/database-only-cost).
- **Render Postgres** is operationally simplest beside the Render app and uses private networking in the same region. Root `render.yaml` now describes the static site and a paid starter Docker app service, but no hosted database is provisioned. The small free DB expires and must not be used for durable user data.

These provider plans are not interchangeable on recovery, availability, pause behavior, support and networking. Choose based on verified restore requirements and app connection behavior, not just a $0 tier.

## Model and auth costs

The demo also caps incoming JSON at 4 MiB per UTC day. At the maximum size of 48 KiB per request, 85 full requests fit with 16 KiB remaining. This byte allowance covers tool definitions and messages. Actual provider tokenization and charges still require separate accounting.

The separate demo proxy now reserves a maximum of 500 calls and 256,000 requested output tokens per UTC day under its checked-in configuration. Budget one extra Durable Object request per locally admitted call, plus counter reads and successful reservation writes. A full day of 500 calls permits an average output allowance of 512 tokens each. With the default 1,024-token allowance, the output ceiling instead permits 250 calls. Input costs remain separate. These limits have only been tested locally.

Model inference is excluded. The current Rust publisher-funded route is disabled in hosted mode; the separate public LLM proxy has no verified global provider spend cap. A user-provided API key shifts provider charges to that user/account but does not make model calls free. Do not turn on publisher-funded inference until token quotas, provider billing alerts and global spend limits are implemented.

Authentik or another identity service is also excluded from the totals. It is not integrated or provisioned, and would add compute, database and operational costs. Do not count an open-source license as zero operating cost.

## Practical recommendation

Keep the Render static site on its free static tier while it stays within workspace bandwidth/build allowances. For the full app, budget at least the current Render example: one $7 always-on small web service plus $6 Postgres compute and 5 GB storage ($1.50), approximately **$14.50/month before bandwidth and other usage**. Before connecting real users, move off expiring free databases, validate restore and set a monthly spend alert. Then load-test the current Rust/Python paths and replace the illustrative scale table with measured instance and traffic inputs.
