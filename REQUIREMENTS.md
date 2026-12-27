# Build4Real implementation tracker

The acceptance criteria live in [BUILD4REAL-GOAL.md](BUILD4REAL-GOAL.md). A passing local check applies only to the case it exercises. The [release checklist](release-checks.csv) tracks additional security and release gates. Paths below are relative to `prototype/` unless specified.

| Goal | State | Evidence and next acceptance check |
|---|---|---|
| Free core and global discovery | Partial | Public directory and Workspace can run without a paid key. Verify production cost controls, global coverage and accessibility across all workflows. |
| P0.1 Enterprise experience | Partial | [Navigation and six guides](prototype/Guide-and-performance.md), agent graph, city shortcuts, opportunity dates, mobile Ask AI and Workspace themes. `shell_check.py` exercises responsive controls, `guide_check.py` exercises handoff and simulated speech. Chrome passed 108 route and viewport checks in the navigation matrix. `workspace_ui_check.py` checks signed-in views at eight widths. Check real microphones, physical devices, assistive technology, theme coverage and text scaling. |
| P0.2 Accounts, inbox, profiles, project and startup management | Partial | [Local passkeys](prototype/Account-security.md) and device controls support seven-day demo profiles. `auth_check.py` passed virtual Chrome registration, returning sign-in, session revocation, key management, recent verification and deletion. `community_check.py`, `dashboard_check.py` and `inbox_check.py` exercise project and referral workflows. Production account lifecycle, recovery, organization verification and moderation remain open. |
| P0.3 Permission-scoped personal agents | Partial | [Access controls](prototype/Scout-interface.md) cover job ranking, referrals, drafts, a master pause, note editing and deletion, and single-answer withdrawal. [Opt-in schedules](prototype/Scheduled-checks.md) use city filters and private alerts. [Skills and evidence](prototype/Skill-library.md) covers per-skill years, projects, local résumé excerpts, optional public GitHub metadata, notes and disclosure versioning. `profile_edit_check.py` verifies in-place edits with preserved chat, tool settings, other skills and schedules. Earlier WebKit runs had a first-click timeout and intermittent inbox fetch errors. GitHub contribution and identity verification, multiple projects per skill, richer location and interest preferences and long-running verification remain open. |
| P0.4 Referrals | Partial | `screening_ui_check.py`, `referrals_check.py` and `inbox_check.py` exercise typed challenges, simultaneous roles, human approvals, live private chat and revocation. `catalog_ui_check.py` checks an indexed offer and a private map. `safety_check.py` and `safety_ui_check.py` cover private outcomes and searches, reports, reviewer restrictions, simultaneous requests and blocking. Verify employment and add separate application consent before real use. |
| P0.5 Geospatial experience | Partial | See `atlas.js`, `assets/geo.js`, `world_check.py`, `india_check.py`, `pin_stability_check.py` and `streets_check.py`. `geo_check.mjs` tests longitude wrapping. `date_line_check.py` shows distinct Suva and Apia test pins across the date line. The [visual review](output/playwright/map-review.html) compares three maps on laptop and mobile. Verified office-level coverage, company logos, heatmaps and map performance at scale remain open. |
| P0.6 Agent navigation and monitoring | Partial | `dashboard_check.py` exercises referral, map and inbox. `workspace_map_check.py` covers commands, filters, markers and WebGL fallback. [City watches](prototype/Scheduled-checks.md) support one to five indexed cities or all cities, independently for jobs and referrals. `multi_city_check.py` verifies the worker and `multi_city_ui_check.py` exercises comparison, confirmation and scope changes in Chrome, Firefox and WebKit. `ask_city_check.py` checks Ask AI routing, invalid commands, consent and restoring the draft and filter in Chrome. Event and teammate watches, more saved filters and cross-device recovery remain open. |
| P0.7 Challenge and interoperability | Partial | See `build4real.network.json`, `agent-manifest.json`, `site-actions.js`, `agent_runtime.py` and `Agent-decisions.md`. The private referral protocol is separate from the model-facing directory. Recheck current official rules and validate all SDK paths, delegation limits, capabilities and fallback behavior. |
| P1.1 Onboarding and company verification | Partial | Review `review_startup.py`, `startup_check.py`, `sync_employers.py` and `server/migrations/0002_restricted_roles.sql`. Verify representative authority, change ownership, corrections and moderation with independent accounts. |
| P1.2 Daily ingestion and provenance | Partial | `monitor_check.py` exercises the opt-in monitor with test sources. `catalog_check.py` validates the local importer and active API index. `catalog_db_check.py` uses a rolled-back transaction to check database roles, expiry, removal and changes to employer constraints. The December 20, 2026 test snapshot contained 60 eligible roles out of 73 indexed jobs. Prove daily operational cadence, consent, deduplication and source coverage over time. |
| P1.3 Opportunity categories | Partial | See `assets/schedule.js`, `assets/teammates.js`, `watch_check.py` and `opportunity_check.py`. Complete category, team, reminder and eligibility coverage against the specification. |
| P1.4 Providers, BYOK and costs | Partial | `server/src/ai.rs` and the existing agent runtime support selected provider paths. Workspace matching and screening make no paid model calls. Verify provider-specific secret isolation, budgets, routing, failure modes and optional BYOK end to end. |
| P1.5 Security and privacy | Partial | Three-account isolation, consent, optimistic revisions, cleanup and role grants cover local cases. [WebAuthn and session controls](prototype/Account-security.md) include owner-bound keys, session rotation, revocation and recent verification. `auth_db_check.py` passed the one-time session import, non-revival of revoked sessions, ownership constraints, key cascades and database role restrictions. `review_referrals.py` supports review of reports without exposing parties or chat. Blocking only covers referrals. See root `India-privacy.md` and `security_best_practices_report.md`. Production authentication, abuse prevention, audit controls, official DPDP review and operational enforcement remain open. |
| P1.6 Backend architecture | Partial | Rust, PostgreSQL and per-account SSE are implemented. `server/src/activity.rs` tests coalescing, isolation, stream limits and cleanup. `server/src/scouts.rs` and `server/src/run-scout.sql` implement transactional scheduling, owner locks, read receipts and catch-up. `scout_restart_check.py` verified persistence through a local restart. [Measurements](prototype/Guide-and-performance.md) cover city selection, inventory totals and indexed skill search. All-city ID selection regressed in the synthetic fixture. Measure real scheduler throughput and exercise migration, restore and failure recovery before production. |
| P1.7 Observability and quality | Partial | [Opportunity scout](prototype/Scout-interface.md) displays the browser graph, a selected-step inspector and eight in-memory run summaries. [Scheduled checks](prototype/Scheduled-checks.md) separately retain eight summaries per schedule with match counts, new receipts, latest source checks and database time. `studio_check.py` exercises filtering, account isolation, review links, pause and no model use. Cross-service traces, model usage and incident alerts remain open. |
| P2.1 Citizen services | Pending | Obtain authoritative jurisdiction-specific sources, implement eligibility guidance and test uncertainty, stale policies and consent. |
| P2.2 Testing and documentation | Partial | See the tests above, `README.md`, root `System-design.md` and `Build4Real-Architecture.md`. Reconcile design documents with shipped behavior. Run complete regression, browser, load, accessibility and recovery suites. |
| P2.3 Demo and delivery | Partial | Local captures in `research/workspace-light.png`, `research/workspace-dark.png` and `research/screening-workspace.png`. Finish an explained demo under two minutes and recheck the submission package. No publication, external outreach or submission is authorized. |

## Reproducing the Workspace checks

P1.5 — `python prototype/chat_isolation_check.py` passed in Chrome across guest, profile creation, profile deletion and a new guest. It checks message and trace text, Ask AI and guide drafts, and subsequent intercepted gateway requests. Deleting a fictional second profile during a held request discarded the old document. These checks do not establish erasure at a model provider.

P1.4 — [Review before sending](research/chat-review.png). `python prototype/chat_review_check.py` intercepted the model gateway in Chrome and verified the accepted message, cancelled and changed drafts, keyboard focus, four layouts and axe. `python prototype/ask_city_check.py` passed with local routes and no external calls. Live steering, alternative model providers and other entry points need separate verification.

P0.3 and P0.6 — `agent_lookup_check.mjs --freshness` covers eleven private read commands, five unsupported personal requests and five public or blank inputs. Chrome `ask_city_check.py` checks the handoff from Discover and `access_ui_check.py` exercises the signed-in disclosure view. This English command filter cannot identify all personal information in arbitrary chat.

P0.4 [Shared answers](research/shared-answers.png) — `python prototype/access_ui_check.py` passed in Chrome with fictional accounts. It exercises the Access shortcut, collapsed answers, keyboard review, cancellation, removal from the provider view, private note retention and guide placement on mobile.

P0.4 secondary-skill follow-up — `add_skill_note` targets one missing topic on a pending request and preserves the project version. Rust tests passed 4/4. The rebuilt service passed `skill_check.run(False)` on loopback port 8759. Chrome passed `python prototype/skill_ui_check.py --missing-note` and `python prototype/screening_ui_check.py` on 8746. `scout_schedule_db_check.py` verifies restricted append access, no direct column writes, wrong-topic rejection, no overwrite and no automatic disclosure.

P0.4 — `screening_ui_check.py` covers missing primary-skill evidence, adding a private note, preview cancellation, provider isolation, skipping and independent approvals. `access_check.py` and `screening_check.py` cover paused permissions, concurrent decisions and disclosure withdrawal.

P0.3 — [Check my match](research/job-explanation.png) uses the same enabled-skill and experience comparison as job picks. `node prototype/agent_lookup_check.mjs --freshness` checks 25 combinations and disabled tools. `python prototype/quick_find_check.py` verifies keyboard focus, 390 px dark mode, private project exclusion, cleanup after collapse and no workspace writes during search.

P0.5 and P0.6 — Discover and the shortlist share `withinViewport`. `geo_check.mjs` verifies both longitude conventions and shifted world copies, including boundary points. `date_line_check.py` checks visible Suva and Apia pins at two widths. `guide_map_check.py` checks Antarctica with online listings excluded, then separately compares counts across the directory, Career scout and guide for Flutter at Knight21 within 50 km of Kakinada and verifies an empty Darwinbox result. These cases depend on the current catalog. `explorer_check.py` passed at 375 and 1280 px. `agent_lookup_check.mjs --freshness` verifies that company and city lookup respects source, review status and expiry.

P0.6 city scope regression check — `guide_map_check.py` opened [Tokyo at 320 px](research/guide-empty-city.png) with zero indexed roles and no watch action, then verified Hyderabad restored the watch action. The example cities depend on current listings. `node prototype/agent_lookup_check.mjs --freshness` independently checks zero counts, alternative queries and clearing the selection with fixed data.

### Account and command finder regression run

The combined sign-in check restored a saved Projects view after logout and passkey sign-in. The signed-in [laptop](research/workspace-member-1366.png), [phone](research/workspace-member-390.png) and [narrow phone](research/workspace-member-320.png) captures include the opening view control. The Chrome test checks toolbar heights at 320, 360, 390, 430 and 1366 pixels after a wrapped Post project label was found during visual inspection.

The [saved opening views](prototype/Workspace-commands.md#saved-views) use owner-scoped PostgreSQL settings with a separate revision counter. Chrome, Firefox and WebKit each passed all six views across reloads, seven picker sizes, cancellation, invalid choices, stale updates, private ownership and unchanged agent memory. [Laptop picker](research/view-picker-1366.png) and [phone picker](research/view-picker-390.png) show the choices. `dashboard_check.py` verified that a map-to-referral jump takes priority over a saved My offers preference, followed by both approvals and chat. These preferences change the starting layout. They confer no organization roles or privileges.

On December 20, 2026 the local app passed 324 layout checks across six routes and 18 viewport sizes per engine. The recorded runs are [Chrome](research/commands-matrix-chrome.json), [Firefox](research/commands-matrix-firefox.json) and [WebKit](research/commands-matrix-webkit.json). Each reported zero detected overlaps, out-of-bounds controls and undersized controls under the test thresholds. The [axe report](research/layout-accessibility.json) covers 18 Chrome views including Ask AI, the agent inspector and dark mode. No automated violations were reported. Items marked for manual review remain open.

After the changes, `studio_check.py` passed graph inspection, keyboard focus, draft protection, manual refresh, trace isolation, map navigation and pause without a model call. `screening_ui_check.py` passed preview cancellation, evidence-only answers, missing evidence and mutual approval without external requests. `inbox_check.py`, `access_check.py`, `skill_check.py`, `retention_check.py` and the three Rust unit tests also passed in the local environment. See [laptop Workspace](research/commands-workspace-1366.png) and [phone Workspace](research/commands-workspace-390.png).

The [command finder](prototype/Workspace-commands.md) passed seven sizes each in Chrome, Firefox and WebKit. The checks covered keyboard selection, a live city map, skills, history, invalid input and zero API writes from commands. [Desktop preview](research/commands-city-1366.png) and [mobile navigation](research/commands-mobile.png) show synthetic sessions. [Passkey setup](research/account-setup-390.png) and [device management](research/account-sessions-1366.png) passed 14 layout checks and four automated accessibility audits across both states. Passkey ceremonies used Chrome virtual authenticators only.

Build the Rust server with the locked dependencies and start the local services as described in [the README](prototype/README.md). From the repository root run the following in sequence. The browser checks use independent Chrome sessions and create temporary synthetic profiles. Use an isolated local database with no competing offers for the sample trainee role.

```powershell
cargo test --locked --manifest-path prototype/server/Cargo.toml
node prototype/workspace_agent_check.mjs
python prototype/auth_check.py
python prototype/auth_db_check.py
python prototype/opening_view_check.py
python prototype/opening_view_check.py --engine firefox
python prototype/opening_view_check.py --engine webkit
python prototype/quick_find_check.py
python prototype/quick_find_check.py --engine firefox
python prototype/quick_find_check.py --engine webkit
python prototype/layout_matrix_check.py --tag commands
python prototype/layout_matrix_check.py --tag commands --engine firefox
python prototype/layout_matrix_check.py --tag commands --engine webkit
python prototype/referrals_check.py
python prototype/screening_check.py
python prototype/access_check.py
python prototype/skill_check.py
python prototype/profile_edit_check.py
python prototype/skill_ui_check.py
python prototype/skill_ui_check.py firefox
python prototype/skill_ui_check.py webkit
python prototype/scout_schedule_db_check.py
python prototype/scout_performance_check.py
python prototype/scout_performance_check.py --skills
node prototype/agent_lookup_check.mjs
python prototype/shell_check.py
python prototype/shell_check.py firefox
python prototype/shell_check.py webkit
python prototype/guide_check.py
python prototype/guide_map_check.py
python prototype/layout_matrix_check.py --tag navigation
python prototype/scout_schedule_check.py
python prototype/scout_schedule_ui_check.py
python prototype/scout_schedule_ui_check.py firefox
python prototype/scout_schedule_ui_check.py webkit
python prototype/city_watch_ui_check.py
python prototype/city_watch_ui_check.py firefox
python prototype/city_watch_ui_check.py webkit
node prototype/geo_check.mjs
python prototype/date_line_check.py
python prototype/multi_city_check.py
python prototype/multi_city_ui_check.py
python prototype/multi_city_ui_check.py firefox
python prototype/multi_city_ui_check.py webkit
python prototype/ask_city_check.py
python prototype/city_referral_journey_check.py
python prototype/access_ui_check.py
python prototype/access_ui_check.py firefox
python prototype/access_ui_check.py webkit
python prototype/city_scout_check.py
python prototype/workspace_ui_check.py
python prototype/screening_ui_check.py
python prototype/safety_check.py
python prototype/safety_ui_check.py
python prototype/dashboard_check.py
python prototype/inbox_check.py
python prototype/community_check.py
python prototype/monitor_check.py
python prototype/catalog_check.py
python prototype/catalog_db_check.py
python prototype/catalog_ui_check.py
python prototype/workspace_map_check.py
python prototype/map_startup_check.py
python prototype/brief_map_check.py
```

The catalog integration tests require fresh snapshots. The mobile employer test uses the Knight21 App Developer listing in Kakinada. If that listing expires, verify the source before selecting a new fixture. Screenshots from this flow are in `research/offer-indexed.png`, `research/referral-indexed.png`, `research/workspace-map.png` and `research/workspace-map-mobile.png`.

## Responsive release checks

Run sequentially on a local machine with Chrome, Python Playwright and the local services running. The accessibility script reads a local copy of axe-core. Set `B4R_AXE` to an existing `axe.min.js` to use a different installation.

```powershell
python -m playwright install firefox webkit
npm install --prefix "$env:LOCALAPPDATA/Build4Real/layout-audit" --ignore-scripts --no-fund --no-audit axe-core@4.14.1
foreach ($engine in 'chrome','firefox','webkit') {
    python prototype/studio_check.py $engine
    python prototype/layout_matrix_check.py --engine $engine
    python prototype/interaction_layout_check.py $engine
}
python prototype/accessibility_check.py
python prototype/ask_probe.py
python prototype/directory_map_check.py
python prototype/agent_ui_check.py
python prototype/pin_stability_check.py
python prototype/employer_check.py
python prototype/company_check.py
python prototype/events_check.py
```

The matrix uses 18 viewports from 320 × 568 through 1920 × 1080 on Workspace, Discover, Opportunities, Projects, Builders and Startups. The JSON reports in `research/layout-matrix-*.json` cover page overflow, clipping, overlap among selected navigation and workspace controls, and a 24 CSS pixel minimum for visible buttons, navigation and summaries outside the map. The interaction test separately exercises the agent, reduced motion, keyboard activation, touch simulation, profile editor, Ask AI, map handoff and navigation. Chrome also checks six overview resizing cases. The map tests measure marker presence and control spacing, not geographic accuracy. Desktop browser emulation cannot replace hardware, on-screen keyboard or screen reader testing.

The local axe-core output in `research/layout-accessibility.json` distinguishes detected violations from checks still needing manual review. It covers both desktop and phone layouts, the six main pages, the activity dialog, Ask AI and dark Workspace. A clean automated scan alone does not establish conformance.

### Current local evidence

- The [laptop dashboard](research/skills-dark-1440.png) and [phone view](research/skills-light-390.png) show the private skills library. `skill_ui_check.py` passed ten sizes apiece in Chrome, Firefox and WebKit with local PDF and text extraction. It uses a fictional résumé with an embedded link, rejects an eleven-page document and checks request bodies for unselected text. Chrome also checked the consent-gated GitHub preview. [Seven axe-core scans](research/skills-a11y.json) including the [edit warning](research/skills-edit-warning-390.png) reported no violations. Complex backgrounds still warrant manual contrast review.
- After adding the Skills tab, [Chrome](research/skills-matrix-chrome.json) passed 108 page and viewport combinations. `profile_edit_check.py` checks that a withdrawn answer stays withdrawn when text is restored, subsequent primary edits cannot leak a new project, and a newly approved request can use current evidence. The legacy full replacement operation still clears related data. **Edit preferences** uses the new in-place operation.
- `skill_check.py --github` verified the public metadata path with octocat/Hello-World and fictional local accounts. Tests covered cross-account access, invalid sources, experience per skill, map eligibility, private lookups, scheduled matches, tool pauses, stale versions, concurrent writes, replacement, deletion and retained approved chat. The [Skills guide](prototype/Skill-library.md) explains the self-reported evidence boundary. `scout_schedule_db_check.py` also checks the restricted database roles and deduplication when two skills match one listing.

- [City watch on a laptop](research/city-watch-1440.png), [phone](research/city-watch-390.png) and [night view](research/city-watch-dark-390.png) exercise the Workspace map with a signed-in synthetic account. Chrome, Firefox and WebKit passed seven layouts each. The test includes unknown cities, cancellation, an existing schedule, changing frequency after consent, a disabled tool and the number of writes. Inspection found an oversized badge highlight that intercepted clicks and a dark theme background mismatch. Both were corrected. The test now checks the highlight bounds. After matching the pin name to its visible count and city, [four Chrome axe checks](research/city-watch-a11y.json) reported zero violations. Some ARIA and contrast checks require manual review.
- `city_referral_journey_check.py` passed with two independent Chrome contexts. A member selected a referral pin and confirmed a watch. A real worker delivered an alert. The member then chose to share a project and one exact note. The [phone review](research/journey-review-phone.png) and [laptop chat](research/journey-chat-laptop.png) show the states before and after separate approvals. The test checks seven confirmed actions through closure, no automatic request or model use and no unrelated note in the provider view. The posting came from the local index. The offer, evidence and members were fictional.
- `scout_schedule_check.py` exercises the real worker on three fictional accounts and checks stale edits, permission gates, read state, privacy and review boundaries. `scout_schedule_db_check.py` uses a rolled-back fixture to verify expiry, role restrictions, source loss and restoration, eight-run retention and deletion. `scout_restart_check.py` observed service downtime, advanced the deadline on its own synthetic profile and confirmed a single catch-up after restart. This does not establish daily availability over time.
- [Scheduled jobs and referrals](research/schedules-light-1440.png) and [phone controls](research/schedules-dark-390.png) passed the schedule workflow at seven sizes each in Chrome, Firefox and WebKit. A first WebKit check measured a layout failure when resizing to 390px. A repeat waited for the viewport and two animation frames before checking geometry. The browser suite uses the local career index, two synthetic sessions and no external provider calls.
- The [grouped alert review](research/scheduled-alerts-390.png) combines a job and referral at the same full title and source. The test checks independent read state for two different openings. Five [axe-core checks](research/schedules-a11y.json) reported no violations. Contrast on complex backgrounds still requires manual review.

- [Map scout](research/city-scout-linked.png) links city rows to visible markers or clusters without changing the camera. `city_scout_check.py` passed keyboard selection, ranking, sample separation and 22 toolbar cases. `comparison_evidence_check.py`, `hiring_layer_check.py` and `agent_ui_check.py` passed in Chrome. The snapshot displayed 73 indexed roles and seven separate samples. The Hiring only filter excludes samples. These counts are snapshot-specific.
- [Access on laptop](research/access-light-1440.png) and [phone](research/access-dark-390.png) use synthetic profiles. The four logged-in permission checks in `research/access-a11y.json` and 18 additional checks in `research/layout-accessibility.json` found no automated violations after correcting the dark startup button and city names. Manual contrast checks remain open.
- After scoping the old task list padding rule, the [Chrome](research/city-matrix-chrome.json), [Firefox](research/city-matrix-firefox.json) and [WebKit](research/city-matrix-webkit.json) reports each passed 108 route and viewport cases. Regenerate using `python prototype/layout_matrix_check.py --engine chrome --tag city` and repeat for firefox and webkit. An early run exposed clipped mobile map controls in Firefox. `map_startup_check.py` checks deferred geometry on a direct Workspace visit, closing and reopening a map before loading finishes, and retained filters. Both `workspace_map_check.py` cases passed with and without WebGL.

- The 324 route and viewport combinations passed across the three desktop browser engines. Agent activity, profile editing, the map dialog, Ask AI and navigation passed at 1366 × 768, 390 × 844, 320 × 568 and 844 × 390 in all three engines. Under concurrent browser load some checks timed out. Run suites one at a time.
- The 18 automated axe-core scans reported no violations after adjusting navigation names and chat contrast. Complex backgrounds, some map names and ARIA attributes still require manual inspection.
- `map_startup_check.py` holds back the initial geometry file, opens the map, closes it, reopens it and chooses a city. Releasing the file restores the map without replacing the active result nodes. `workspace_map_check.py` also exercises the browser without WebGL.
- `research/layout-workspace-1366.png`, `research/layout-workspace-390.png` and `research/layout-discover-390.png` show the responsive layouts. `research/workspace-tour.mp4` is a silent local preview. Regenerate with `python prototype/record_workspace.py` using FFmpeg, ffprobe and Playwright. The temporary profile is fictional. A narrated challenge submission remains outstanding.
