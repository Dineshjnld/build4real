# Local verification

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
