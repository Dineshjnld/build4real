# Build4Real | India privacy engineering and incident playbook

Design review dated 20 December 2026. Apply the protections throughout the product. Determine jurisdiction per processing activity. These are engineering decisions and legal review questions, not a certification. No production processing was inspected.

## Commencement and scope

Use the [Act](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf), [Act commencement notification G.S.R. 843(E)](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf) and [final Rules G.S.R. 846(E)](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf). Cross-check the [Ministry’s rules and corrigendum index](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025%3B).

| Phase | Statutory trigger | Product decision |
|---|---|---|
| November 2025 | On publication. Rules 1, 2 and 17–21, including Board arrangements, plus initial Act provisions | Assign an accountable privacy owner and keep regulatory contacts up to date. |
| November 2026 | One year after publication. Rule 4 and relevant Act provisions on Consent Managers | Keep ordinary in-product consent receipts distinct from the regulated role. Do not advertise Build4Real as a registered Consent Manager. |
| May 2027 | Eighteen months after publication. Rules 3, 5–16, 22 and 23 and most operational Act duties | Internal readiness by 30 April 2027 or before collecting real pilot data, whichever comes first. Use synthetic fixtures until the launch gates pass. |

The notification is dated 13 November. A [government implementation circular](https://it.delhi.gov.in/sites/default/files/IT/circulars-orders/annexure-i.pdf) uses 14 November and 14 May. Plan against the earlier date and have Indian counsel confirm the exact publication-based computation. Review the [December 2025 corrigendum summary](https://ziplaw.in/dpdp-references-2025/reference-4/) and [October 2026 order summary](https://ziplaw.in/dpdp-references-2025/reference-5/) against certified Gazette texts before sign-off. The summaries are secondary sources. Check for intervening orders and continuing IT Act, SPDI, intermediary and sector duties. Do not wait for phase three to assess current obligations.

Under sections 2–3 assess digital processing within India and processing abroad connected to offering goods or services to people in India. Record who determines purpose and means. Treat Build4Real as the likely Data Fiduciary for profiles, ranking and applications. Map employers, community partners and providers individually. A free service still needs assessment. A registered company name may be nonpersonal while a founder email, sole proprietor name, GitHub handle, home address or identifiable embedding may be personal.

## Data flows and controls

| Flow | Default and purpose | Release evidence |
|---|---|---|
| Sign-in | Collect required identity and verified contact only. No automatic import of repositories, followers, email lists or location | Scope snapshot and signup notice |
| Directory ingestion | Use permitted organization fields. Quarantine personal fields. Section 3 public-data exclusion requires evidence of who made information public and why. Third-party republication alone does not establish it | Per-field source, permissions, time, exclusion or processing ground, reviewer and appeal path |
| Builder discovery | Private account by default. Separate switches for public profile, city aggregate, matching and search engine visibility. No precise coordinates, home-based office pins or live tracking | Anonymous and signed-in view tests after withdrawal |
| Applications and work | Share only with named intended reviewers. Separate public credit from project access. Explain what recipients can retain outside the platform | Recipient log, removal and withdrawal rehearsal |
| AI and search | Process minimized context for the requested task. No training on user content by default. No raw chat in analytics. Personalization and saved memory separately revocable | Context inspection, embedding lineage, deletion replay |
| Notifications | Distinguish requested alerts, service notices and optional campaigns. No bundled marketing consent | Topic, destination, cadence, consent receipt and cancellation test |
| Processors and transfers | Review email, maps, AI, auth, logging, backups and CDN providers including IP and viewport disclosure. Prefer self-hosted tiles. Block unapproved regions and subprocessors | Contracts, processing instructions, breach escalation, deletion evidence, transfer register and failover region tests |

### Consent and rights

1. Before processing, register specific purpose, fields, accountable owner, necessity, ground under sections 4–7, recipients, country, retention, children and withdrawal consequences. Do not substitute a generic legitimate-interest flag for a section 7 use. Block missing or expired decisions.
2. For consent use a standalone, accessible, plain notice with itemized data, purpose, service enabled, privacy contact and routes for withdrawal, rights and Board complaint. Offer English or the user's chosen Eighth Schedule language as required. Use affirmative, unbundled choices without preselection. Handle earlier consent notices under section 5. Store version, locale, purpose, affirmative event, time and withdrawal history.
3. Let users withdraw as easily as granting. In one transaction deny future optional use, advance a subject privacy version and emit an outbox event. Recheck version at reads, export, model dispatch and delivery. Notification workers must cancel stale jobs. Fail closed on unavailable policy. Show propagation status, exceptions and appeal path.
4. Publish an accessible privacy centre and business contact. Provide authenticated access summaries and sharing information, correction, completion, updating, erasure, grievance and nomination. Minimize identity evidence, support account-loss recovery, check nominee authority and redact other people’s data. Include a complaint escalation route after internal redress. Rule 14 requires publication of a grievance response period no longer than 90 days when operative. Propose 48-hour acknowledgement and 15-day response, subject to any shorter applicable deadline.
5. Issue one case ID with request type, scope, timestamps, due date, reviewer, processor acknowledgements and closure proof. Use step-up authentication and expiring download links for sensitive responses. Never expose raw identity evidence to support chat.

### Children, guardians and designation

DPDP defines a child as under 18. Before enabling identified participation implement age-appropriate screening and verifiable parental consent under section 9 and Rule 10 where applicable. Minimize age evidence, prefer a reliable age assertion, and assess any provider. For a person with a lawful guardian under the relevant disability law use Rule 11 authority checks. Disability alone is not proof of guardianship. Do not assume student, education or startup exemptions.

Proposed pilot safeguard pending review: keep under-18 or unresolved account requests out of public discovery, direct contact, behavior-based recommendations and location features. Offer nonpersonal browsing. Do not enable identifiable child onboarding until the guardian flow, child welfare review and safeguards pass. No targeted advertising, tracking or behavioral monitoring of children. Include withdrawal and transition at adulthood. Never infer age from a name or photograph.

If notified as a Significant Data Fiduciary, activate section 10 and Rule 13 duties including India-based DPO reporting to the governing body, independent data audit, annual impact assessment and audit, significant findings reporting, algorithmic due diligence and any specified local processing restrictions. Conduct voluntary impact reviews now for matching, location and children. Section 16 and Rule 15 require transfer and government-order review. Avoid assuming universal India-only hosting or unrestricted overseas processing.

## Retention and erasure

Privacy owner and counsel approve a machine-readable schedule per data class and processing date. Keep active purpose, legal retention, backup expiry and visibility separate.

- On withdrawal or end of purpose stop unnecessary processing and erase where required, including processors. Immediately suppress withdrawn public views. Internal target for derived stores is 24 hours, with immediate query-time denial. Purge indexes, vectors, thumbnails, sessions, exports and CDN objects. Inform users about limits on copies independently retained by others.
- When applicable Rule 6(1)(e) covers one-year retention for relevant security logs and personal data, subject to contrary legal requirements. Rule 8(3) separately specifies at least one year from processing for personal data, associated traffic data and other processing logs for Seventh Schedule purposes, with erasure thereafter subject to lawful exceptions. Classify even transient AI inputs before enabling them. Do not assume prompt logging is either universally required or universally forbidden.
- Separate legally necessary records into a restricted encrypted store with purpose-specific access, legal basis, start and expiry, hold owner, periodic review and audited destruction. Never reuse these records for recommendations, training or analytics. Capture no extra payload just because storage exists. Resolve overlaps before launch.
- Assess Third Schedule applicability by service class, purpose and Indian registered users. For example the social media intermediary entry starts at two crore registered users in India. If applicable implement the three-year inactivity calculation with schedule exceptions and Rule 8(2) advance notice at least 48 hours before erasure. Do not automatically retain all profiles for three years.
- Backups have controlled expiry. Before reconnecting a restored database replay withdrawal and deletion events from a separate durable ledger, reapply holds, rebuild indexes and run a deleted-subject probe. Monitor overdue processors daily.

## Incident clocks

Use the [CERT-In directions, paragraphs ii and iv and Annexure I](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf) independently of [DPDP Rules 6–7](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf#page=26). Log detection, notice, awareness and notification times separately in UTC. A vendor must page the team immediately on suspected exposure under its contract.

| Trigger | Owner and response | Proof |
|---|---|---|
| Suspected confidentiality, integrity or availability loss | On-call opens incident, isolates affected paths, revokes credentials, preserves scoped evidence and pages privacy lead. Internal target 15 minutes | Timeline, affected tenants, categories, processors and containment |
| Covered entity notices or is informed of a listed CERT-In incident | Security lead reports to CERT-In within six hours where applicable. Do not wait for completed forensics. Maintain point of contact, compliant clock synchronization and secure rolling 180-day ICT logs in Indian jurisdiction where directed | Submission receipt, clock and log location checks |
| Data Fiduciary becomes aware of a personal data breach when Rule 7 applies | Without delay notify the Board and each affected individual through account or registered channel. Give Board nature, extent, timing, location and likely impact. Give people clear facts, consequences, mitigation, protective steps and contact | Approved templates, dispatch and failure logs, accessible alternatives |
| Within 72 hours of that awareness | Send Board updated details, circumstances, causes, mitigation, relevant findings, recurrence prevention and report on notices. Longer period only if permitted by Board on written request | Receipt, extension decision, follow-up and remediation owner |

Exercise a cross-team application leak and an accidental public map release quarterly. Simulate unreachable users, unavailable processors and partial facts. Counsel checks applicable triggers in parallel. Do not let the 72-hour follow-up postpone initial notices. Keep legal notices human-authorized with backup approvers and established out-of-hours routes.
