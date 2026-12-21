# Build4Real field guide and workbench

Start at [the field guide](http://127.0.0.1:8746/assets/start.html). The default application URL continues to open Discover so existing links keep working. Press Ctrl + . or Command + . to open shortcuts from any main destination. Use Tab, Enter and Escape to operate the dialog. In Workspace, Ctrl + K opens the private command picker. The guide explains the local demo boundary.

## Direction study

The comparison uses design judgments on a 1–5 scale. These are qualitative assessments, not usability-test scores.

| Direction | Usability | Originality | Accessibility | Density | Scalability | Main risk |
|---|---:|---:|---:|---:|---:|---|
| Geographic atlas with persistent full-screen map and pins | 4 | 5 | 3 | 3 | 3 | A spatial layout obscures work without coordinates and needs a full keyboard list alternative |
| Conversation desk with a transcript and inline tools | 3 | 3 | 4 | 2 | 3 | Comparing multiple employers and pending approvals requires excessive scrolling |
| Field guide and workbench with a selection and its evidence | 5 | 4 | 4 | 5 | 5 | Too many competing controls on phones unless secondary actions move to the menu |

Choose the workbench. The landing page gives people a route into real work. The selected city, employer and source stay together. A run opens into step evidence, a deadline into the organizer's page and a team brief into applicant review. The map and assistant remain available for questions that benefit from them. Dates describe feed checks. Always confirm openings at the employer.

## Research trail

Public product pages and documentation informed these choices. No access to private vendor dashboards was needed.

* [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) and [Vercel Geist](https://vercel.com/geist/introduction) informed the subdued navigation and common control scale.
* [Cursor](https://cursor.com/docs/agent/overview) and [LangSmith](https://docs.langchain.com/langsmith/studio) informed the separation of the agent's task, steps and outcomes.
* [Perplexity Spaces](https://www.perplexity.ai/en-GB/hub/blog/a-student-s-guide-to-using-perplexity-spaces) informed source visibility and scoped search.
* [Raycast](https://manual.raycast.com/quicklinks) and [Notion](https://www.notion.com/help/navigate-with-the-sidebar) informed global shortcuts and the collapsible rail.
* [Figma](https://www.figma.com/blog/properties-panel-and-annotations-now-in-figma-make/) informed keeping the inspector near the current selection.
* [GitHub Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects) informed the directory and work queue.
* [n8n](https://docs.n8n.io/workflows/executions/single-workflow-executions/) informed distinguishing a workflow's configuration from its execution record.

## Component reference

The Rust application serves native ES modules. Keep the existing DOM, access checks, map and browser agent network intact. There is no client hydration step. Frontend changes take effect when the app reloads. Do not place keys in HTML or static configuration.

| Component | Implementation | Behavior |
|---|---|---|
| Theme, spacing and control states | assets/design.css, assets/scout.css | 4px base spacing, 6px controls, Inter variable text, serif section introductions, electric blue actions, named ink, surface, line, semantic and muted colors |
| Navigation and shortcuts | index.html, workspace.js | Semantic anchors, native modal, keyboard access, route changes, persisted appearance |
| Search and review | workspace.js, assets/quick-find.js | Current results, keyboard selection, mobile disclosure, source and map actions |
| Directory and deadlines | workspace.js, assets/design.css | Aligned comparison rows and responsive disclosure of actual employer listings |
| Agent graph and run inspector | assets/agent-view.js, assets/execution.css | Inspect stages, compare saved runs, inspect access and skills. Existing tools and approvals remain authoritative |
| Chat and handoff | app.js, assets/companion.js | Keep private commands local and use existing handoff, consent and model controls |
| Account and onboarding | assets/start.html, assets/account.js, passkey.html | Product guide, local profile and account-specific verification |

## Verification

From the repository root run `python prototype/design_check.py` against the local demo. It records route captures in research/design and stores timing, layout, accessibility and console results in report.json. Use `python prototype/role_queue_check.py` and `python prototype/studio_check.py` for detail selection and run navigation. The separate Rust release uses `cargo build --locked --release --manifest-path prototype/server/Cargo.toml`. Additional setup and data boundaries are in README.md and PRODUCT-AUDIT.md.

Automated accessibility checks cover only the rendered states. Screen reader review, human evaluation of contrast on map tiles, real passkey ceremonies, live provider billing and production infrastructure remain separate checks.
