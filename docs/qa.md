# Local verification

## Agent room and challenge release

The browser graph uses [Cognizant's agentic-web format](https://github.com/cognizant-ai-labs/agentic-web/blob/6d14439f0e3c311e83b48ed84ba0fb6fae1d0fb4/docs/worldwide_agentic_web_mvp_spec.md). Its five agents and four read tools are published as resolved JSON. The four 3D stations show roles for the selected workflow. The local planner resolves the active front agent and its specialist routes through the Neuro-SAN kernel, calls the browser action registry, and records only timing and role metadata for the practice graph. Ask AI uses provider-driven tool selection after visitor review. No standalone Python Neuro-SAN service is required.

### Reproduce from the repository root

```sh
npm --prefix prototype test
node tools/check-runtime-compatibility.mjs
node tools/check-action-boundaries.mjs
node tools/build-public.mjs
python tools/check_wwaw.py
python tools/check-browser-network.py
python tools/check-agent-plan.py
python tools/check-peer-runtime.py
python tools/check-personal-agent.py --public
python tools/check-collaboration.py
python tools/check-public.py --visuals chromium
```

Use a fresh build of the full app for the account checks. Its Rust executable embeds the network and manifest when compiled. Restarting an old binary cannot update those definitions. The following scripts create temporary fictional participants and remove them after testing.

```sh
python tools/check-personal-agent.py
python tools/check-referral-agents.py
python tools/check-team-agents.py
```

For the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/6d14439f0e3c311e83b48ed84ba0fb6fae1d0fb4/conformance), use a separate checkout of Cognizant's repository at revision `6d14439`. Supply the Chrome executable with `--chrome` where necessary.

```sh
node ../agentic-web/conformance/check_site.mjs https://build4real.onrender.com/ --scripted-only
python tools/check-browser-network.py https://build4real.onrender.com/
python tools/check-agent-plan.py https://build4real.onrender.com/
```

On December 23, 2026 the official checker passed the public HTTPS site in scripted mode. Its browser run exercised the directory. The separate network test intercepted model traffic in Chromium, verified all four tool receipts and checked how missing credentials and traces are handled. Paid inference, real provider acceptance, and a production partner were outside these checks. A local two-origin test covers peer consent and isolation. Results for the current checks do not establish that every legacy scenario passes.

## Public frontend checks

Run these commands from the repository root with Python Playwright and its browser engines installed.

```sh
node tools/build-public.mjs
python tools/check-public.py --providers
python tools/check-public.py --visuals
python tools/check-collaboration.py
```

The collaboration walkthrough checks the skill matcher, message categories, agent exchanges, profile, project and builder views, keyboard focus and phone navigation in Chromium. It runs on the static export by default. Use `python tools/check-collaboration.py http://127.0.0.1:8746` for a guest session in the local app. Both modes check the fictional project discussion and leave accounts and live conversations untouched. The guest check also blocks the workspace API to verify that sample matching, the network and tab-local activity still work.

The provider checks intercept catalog requests locally. The visual checks serve the exported app on a temporary loopback port and run Chromium, Firefox and WebKit in sequence. Append an engine name to limit the run, for example `python tools/check-public.py --visuals chromium`.

Each browser checks Discover in grid and list view at 21 viewport sizes, then four additional routes at four sizes. The interaction checks cover a city search, details, empty results, and retry after a blocked directory request. Review screenshots and per-engine error reports in `output/playwright/`. The layout checks flag overflow, clipped controls, overlapping toolbars and small targets. Inspect the images for typography, visual balance and image quality.

Run `prototype/layout_matrix_check.py`, `prototype/accessibility_check.py` and `prototype/discover_ui_check.py` separately with the local app running for the complete route matrix, automated accessibility checks, and WebGL fallback tests.

## Personal agent checks

Run `npm --prefix prototype test` for the read-only conversation rules, allowed event fields, membership and team response tests. After the static build, `python tools/check-personal-agent.py --public` checks the guest experience, including the fictional draft, in headless Chromium.

For the full app, run the following from the repository root on a local development instance. These checks create temporary fictional profiles and, for the two-person scenarios, post only between those test profiles. The scripts remove their profiles in cleanup. Run them sequentially on a busy machine.

```sh
python tools/check-personal-agent.py
python tools/check-team-agents.py
python tools/check-referral-agents.py
```

The checks cover name assignment, job explanations, log isolation, team membership and transcript review, a cancelled preview, explicit consent for one saved answer and the referrer’s resulting view. The public walkthrough now includes My agent as its fifteenth route. The counts below describe the earlier collaboration redesign.

## Collaboration redesign checks

The public Chromium walkthrough passed all 14 routes at 1366×768 and 390×844. The separate Discover and directory visual run passed 58 layout checks. The local guest and static walkthroughs covered a practice application, reviewer discussion, agent scenarios, inbox tabs, mobile navigation and light and dark layouts. The guest run also verified a simulated workspace outage.

These results cover selected workflows. The older 90-script run recorded 47 passes, 31 failures and 12 timeouts. The full set, authenticated conversations between two people and live model calls remain unverified for this revision.

## Earlier navigation and interaction audit — 21 December 2026

Tested the full app on `http://127.0.0.1:8746/` and a local HTTP server serving the rebuilt `dist`. The navigation checks follow the actual links and test which control is under the pointer. The layout matrix visits each view directly to check breakpoints separately.

| Area | Result |
| --- | --- |
| Navigation | All 12 destinations passed at 1366×768 and 390×844 in Chromium, Firefox and WebKit. Tested More, arrow keys, Escape, outside click, focus return, theme switching, Back, Forward, reload and changes across the 990/991 px breakpoint. |
| Layout | Chromium: 12 views × 21 viewport sizes (320–1920 px wide), 252 checks. No reported page overflow, toolbar collisions, clipped controls or undersized checked buttons at the end of the run. |
| Accessibility | 34 automated axe scans in Chrome: 12 views plus More, city picker, agent activity, Ask AI and dark Workspace at two widths. No automated violations reported. Manual review is still needed for contrast, ARIA attributes, and whether the city picker's visible labels match their accessible names. |
| Discover and map | Desktop and phone: rotate, zoom, change city, search by alias, handle no results, compare, bookmark, sort, paginate, keep multiple cities, open company details and move to the map. A 320 px run with the search service and WebGL both unavailable passed using the worker and lists. Also checked shortlist, city comparison, radius changes, grid paging and source evidence. |
| Opportunities | Tested calendar date and month controls, expanded details, filters, empty results, job skill matching, retained searches across tab changes and referral handoff. |
| Workspace, projects and referrals | Temporary fictional profiles exercised publication, application, review, revision, team updates, public credit, builder listing opt-in and withdrawal, screening, private drafts, both approvals, note withdrawal and permission changes. Temporary profiles were cleaned up. All eight scout tabs were exercised at desktop and phone sizes. |
| Agent tools | Mission Control graph selection and history, Studio node edits, invalid flow feedback, keyboard movement, undo/redo, approval and cancellation, Knowledge file indexing and removal, and Playground draft handoff passed. |
| Public export | `python -X utf8 -u tools/check-public.py --providers` exited 0. All 12 destinations passed at 1366 and 390 px. The run also verified browser search, saving a company, city selection, referral practice and all seven mocked provider catalogs. An earlier run timed out waiting for the provider picker. |

**Defects reproduced and fixed:** Workspace and the four agent pages changed the top bar into a left rail. Three command-picker shortcuts went to the wrong tabs. Selected graph nodes and calendar dates lost contrast. A Mission Control action clipped at 641 px. Resizing a job preview triggered a WebKit observer loop. History navigation stranded open dialogs. Keyboard focus escaped the expanded map. Job and event searches were discarded on tab changes, hiring totals changed across result categories, and the country filter hid newly created projects without hubs.

### Reproduce from the repository root

Use the running full app, Python Playwright with the three browser engines and Chrome, and a local axe-core installation (`B4R_AXE` can point to `axe.min.js`).

```powershell
python prototype/shell_check.py chromium
python prototype/shell_check.py firefox
python prototype/shell_check.py webkit --device desktop
python prototype/shell_check.py webkit --device phone
python prototype/layout_matrix_check.py --engine chromium --tag menu-audit
python prototype/accessibility_check.py
python prototype/discover_ui_check.py
python prototype/scout_panel_check.py
python prototype/startup_index_check.py
python prototype/agenda_check.py
python prototype/shortcuts_check.py
python prototype/guide_check.py
python prototype/role_queue_check.py
python prototype/quick_find_check.py --engine chrome
python prototype/mission_check.py
python prototype/access_ui_check.py
python prototype/community_check.py
python prototype/teammates_check.py
python prototype/screening_ui_check.py
python tools/check-lab.py
python tools/check-discovery-flow.py
python tools/check-assistant.py
python tools/check-job-cards.py
python tools/check-introductions.py
python tools/check-demo-network.py 8746
node tools/build-public.mjs
python tools/check-public.py --providers
```

`npm test` from `prototype` covers the search engine and task matcher. Local reports: `research/menu-audit-matrix-chromium.json` and `research/layout-accessibility.json`. Screenshots from this run are in `output/qa/` (`more-menu-*`, `workspace-nav-*`, `studio-nav-*`, `cities-globe-*`, `cities-zoom-*`). Generated artifacts are local and ignored by Git.

Scope: browser automation and visual inspection on Windows with emulated screen sizes. Speech and model services used mocks. Physical devices, screen-reader sessions, hardware passkey ceremonies, live paid model responses and the deployed site were outside this run.

## Earlier release checks

Build with node tools/build-public.mjs before testing the browser export. The results below are local observations, with the published Render site checked separately.

| Check | Scope and result |
| --- | --- |
| python tools/visual-review.py after | 11 screens at 1920×1080, 1440×900, 1280×800, 768×1024 and 390×844. No document overflow or uncaught page errors in 55 captures. |
| axe-core | 22 route scans at 1440 and 390 with WCAG 2 A/AA and 2.1 AA tags. No detected violations after naming the mobile search button. This does not establish compliance. |
| Route timing | Median 187 ms from navigation to the script's route readiness marker on a warm local browser. This excludes final map tile loading and does not measure production LCP. |
| python tools/check-lab.py 8758 | Guest screening pause, missing evidence, approval sequence, activity, workflow save, review and cancellation, attachment retrieval, chat draft and keyboard search passed. |
| python prototype/server/src/studio_check.py | Two temporary profiles, authorization, isolation, invalid payloads and credential rejection passed. |
| Original regression checks | tools/check-public.py, prototype/tests.mjs, workspace_agent_check.mjs and startup_data_check.py passed. Four Rust unit tests passed. Targeted ESLint checks on new modules and TypeScript checkJs for workbench.js completed. No project-wide type coverage claim. |
| Cognizant network | Generated files up to date. Partner check passed for local Rust and local static servers. Both local static and existing Render passed scripted Stage 1. Render lacks the new bridge and failed the separate partner check. No real model request in this round. |

Local evidence is under output/qa/before and output/qa/after with per-size images and report.json. The before set uses the prior export frozen under output/qa/baseline/site. Install axe-core under output/qa for accessibility scans. The review caught an unnamed mobile button, clipped node labels and a floating guide overlap. Browser integration also exposed newline loss in single-line chat. The draft handoff now inserts separators.

The visual matrix used Chromium with reduced motion. Real device, screen reader, sustained load, multiple simultaneous authenticated users, provider billing, live model quality, independent security review and regulatory compliance remain unverified. Earlier views retain their existing cards and forms. The screenshots predate the final network metadata and draft separator fixes.
