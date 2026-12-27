# Build4Real product and integration audit

This baseline describes the local prototype before the redesign. It is a code and screenshot review. Runtime test results belong in the release report. The six public navigation destinations are Discover, Opportunities, Projects, Startups, Builders and Workspace. The separate passkey page handles credential ceremonies. Existing profiles are fictional adult demos with a seven-day lifetime.

## Findings that affect the design

| Journey | Friction observed | Design decision |
|---|---|---|
| Find work | The Explore count covers the whole index. The guest list shows up to eight distinct employers, then examples. | Label the subset and give visitors a path to the full index. Keep samples visibly separate. |
| Inspect a role | The mobile assistant can sit on the preview. The location is a city centre. | Keep the map label and source actions clear. Avoid implying office-level accuracy or a verified vacancy. |
| Use the scout | Search, Ask AI and the floating guide look like interchangeable entry points. | Identify local commands, editable guide handoff and optional model chat. Show what will be sent before dispatch. |
| Join a team | The empty Projects view repeats the posting action. Account, profile and agent setup are separate steps. | Prioritize one creation action, explain the first task and return users to the selected project after setup. |
| Inspect map results | World scope, source filters, agent checks and local search compete above the map on phones. | Keep scope and active filters visible. Reveal detailed checks on demand. |
| Approve a referral | Saved skill notes, shared answers and contact release have different audiences. | Make the recipient, exact evidence and pending approval explicit at each decision. Preserve withdrawal and blocking. |

## Scope and integration matrix

All API paths below use the `/api` prefix. The Rust router in `server/src/service.rs` defines the available endpoints. The numbered SQL migrations under `server/migrations/` define persisted records and permissions. Many writes share POST `/workspace`. A named product area can be a view within an existing journey.

| Area | Working foundation | Limit or extension |
|---|---|---|
| 01 Landing | Discover opens the public map and directory | No separate marketing CMS |
| 02 Authentication | Demo creation through workspace, passkeys through `/auth/status`, `begin`, `finish`, `manage` | Cookie-only access until a passkey is added |
| 03 Personal workspace | GET and POST `/workspace`, preferences and saved view | Keep guest discovery separate from private matching |
| 04 Mission control | Scout, inbox, offers, projects and scheduled hits | Aggregate existing records within the current account |
| 05 Agent marketplace | Discovery agents and the public network manifest | No install, publisher or commerce service |
| 06 Workflow builder | Scout graph and node inspection | No storage for arbitrary authored workflows |
| 07 Orchestration | Browser network, site actions and tool permissions | No shared workflow deployment |
| 08 Console | Scout runs, steps, manual rerun and model usage where returned | No durable distributed trace store |
| 09 Projects | Project brief, first task, criteria, owner and stage | Repository evidence is separate from project management |
| 10 Teams | Requests, updates and project stages via workspace | No general collaborative editor, presence or mention system |
| 11 Challenges | `/opportunities`, source links, date and category filters | Registration occurs with the organizer |
| 12 Builders | Shared skills and availability from workspace | Respect profile visibility and opt-in |
| 13 Organizations | Startup directory and owner actions | No verified organization tenancy or enterprise roles |
| 14 Knowledge | Skill projects, `/skills/{record}`, `/referrals/evidence` | Private evidence is unsuitable for a public wiki |
| 15 Copilot | `/model`, `/ai/chat/completions`, local commands and explicit send review | Server buffers upstream reply bytes. No durable general chat history |
| 16 Activity | `/referrals`, `/referrals/stream`, scout hits and updates | Treat a stream event as a refresh signal, not a presence indicator |
| 17 Integrations | `/skills/repository` for a public GitHub reference, `/startups`, `/openings` | No private repository synchronization |
| 18 Analytics | Listing counts, run summaries, related skills and reported tokens | No account billing ledger. Unknown usage must remain unknown |
| 19 Profile | Skills, availability, projects and shipped stage | No externally verified achievement registry |
| 20 Permissions | Tool settings, sharing, sessions, passkeys and deletion | Keep account controls separate from agent permissions |

## Regression priorities

1. Visit each destination as a guest and confirm an empty, unavailable or sample result is labeled correctly.
2. Select a role by keyboard, inspect the source and open its city. Repeat at phone width and after resizing.
3. Using isolated fixtures, create a project, request participation, accept it as owner and check progress from the correct account.
4. Confirm private commands bypass model chat. Preview an answer and cancel. Then approve with both parties and verify the correct contact release.
5. Check draft preservation on failure and clearing of conversation, history and guide state across profile changes. Never use live user records for these tests.

Implementation references include `workspace.js`, `assets/agent-view.js`, `assets/companion.js`, `server/src/ai.rs`, `activity.rs`, `skills.rs`, `scouts.rs`, `Account-security.md`, `Skill-library.md` and `README.md`.
