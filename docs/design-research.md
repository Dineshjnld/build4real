# Build4Real design review

## Product direction

The most important interaction is a handoff. A candidate wants an introduction at a specific company. The employee wants enough evidence to judge a fit and a clear way to say no. At any point either person should be able to tell who acted, what the other party has received, what remains private and who can advance the request. The map establishes context. A request history supplies the evidence.

This review covers the seven original routes at commit `fc5c059`. The evidence includes the 35 Chromium captures in `output/qa/before`, a visual comparison of public product pages and documentation screenshots, and inspection of the application's navigation and referral flows. Public pages do not give access to every product's logged-in experience. The Retool browser capture timed out, so the Retool assessment uses its public documentation only. Screenshots of other products are research material and are not shipped in the app.

## Reference study

| Reference | Observation | Build4Real decision |
| --- | --- | --- |
| [Linear concepts](https://linear.app/docs/conceptual-model) and [Vercel projects](https://vercel.com/docs/projects/overview) | The list screenshot in Linear gives each record a place in a team workflow. Vercel separates a project from the resources under it. | Show the selected scope and active route together. Keep critical state in rows, with one action for the current selection. Changing workspaces must not imply that an account has changed. |
| [Dify agent](https://docs.dify.ai/en/use-dify/nodes/agent) and [Langflow agents](https://docs.langflow.org/components-agents) | Dify distinguishes strategy and agent configuration. Langflow explains agents through examples that connect them to tools. | Start from an editable example. Keep instructions, inputs and allowed tools beside the selected node. A label alone cannot grant a tool permission. |
| [n8n executions](https://docs.n8n.io/workflows/executions/single-workflow-executions/) | Runs are scoped to the workflow being inspected. | Preserve the workflow name and version when inspecting an error. Make retry a separate attempt and keep the original result. |
| [LangSmith traces](https://docs.langchain.com/langsmith/view-traces) and [Langfuse observability](https://langfuse.com/docs/observability/overview) | LangSmith shows trace filters. The Langfuse example keeps a dense record list and detailed inspection pane visible together. | Start with status, step, time and duration. Reveal approved details on demand. An unreported token count or price remains unknown. Raw credentials, screening notes and prompts do not belong in analytics. |
| [Retool classic apps](https://docs.retool.com/apps/quickstart) | Data operations and interface controls have different responsibilities. | Enable a write control only when its authenticated action exists. Keep failure and retry beside the affected action. |
| [Figma collaboration](https://www.figma.com/collaboration/) and [Notion comments](https://www.notion.com/help/comments-mentions-and-reminders) | A shared canvas and a page discussion each have an explicit context. Notion also distinguishes inline feedback. | Preserve the project, role or question that owns a thread. Treat resolving a comment and authorizing disclosure as separate operations. |
| [Flowbase](https://www.flowbase.co/) and [Untitled UI](https://www.untitledui.com/) | Component families are easier to compare than isolated examples. | Reuse the same field, disclosure, status and toolbar patterns across routes. Include hover, focus, disabled and error variants. |
| [Mobbin](https://mobbin.com/), [Refero](https://refero.design/) and [SaaSFrame](https://www.saasframe.io/) | The galleries organize examples by tasks, screens and flows. Refero gives search a visible scope. | Test the complete path from a company to an eligible offer to consent. Include the refusal and return path. Preserve filters across the journey. |
| [21st](https://21st.dev/), [Origin UI / coss](https://originui.com/), [shadcn/studio](https://shadcnstudio.com/) and [Kibo UI](https://www.kibo-ui.com/) | Searchable examples range from primitives such as dialogs to assembled blocks. | Use native controls in this ES module application. Borrow the information structure of a labeled inspector and compact filter bar. Avoid adding a second component runtime for one control. |
| [React Bits](https://reactbits.dev/), [Magic UI](https://magicui.design/) and [Aceternity UI](https://ui.aceternity.com/) | High-motion presentation elements compete for attention alongside task controls. | Reserve motion for an actual state transition. Keep sender, recipient and gate state legible when motion is reduced or WebGL fails. |
| [Agent City](https://github.com/kartikdube/agent-city) and [Dinesh's portfolio](https://dineshjnld.github.io/) | Simulated agents have distinct roles. The portfolio gives a knot silhouette and dot field a recognizable visual identity. | Keep the paired symbols for the referral exchange and use restrained labels elsewhere. A simulation must say so before the first action. |

## Independent critiques of the baseline

### Impeccable operating-interface review

The main source of friction is maintaining context. The candidate can inspect an employer, but a filtered referral page can still present a fictional Fieldnote task. The fictional label helps, yet the selected employer and practice exercise compete. Put the actual match count first and separate practice from the member queue. A timeline on a narrow screen must keep the last meaningful event near the acceptance controls. Use a specific status such as “Waiting for the employee” rather than relying on an animated line.

Heuristic scores use the Impeccable rubric on a 0–4 scale. They are reviewer judgments on the original screens and source paths, not automated compliance results.

| Heuristic | Score | Evidence or uncertainty |
| --- | ---: | --- |
| Visibility of system status | 2 | Practice is labeled. The 1440 map capture shows markers before the basemap is ready. |
| Match with the real world | 3 | Employer, role and experience are familiar. The two possible meanings of employee and candidate need explicit labels. |
| Control and freedom | 3 | Practice can be reset and a person can decline. The return route to the source selection needs verification. |
| Consistency | 2 | Agenda, builder and project records use different densities and tools. |
| Error prevention | 3 | Missing evidence and paused offers stop practice. Review the private disclosure boundary independently. |
| Recognition over recall | 2 | At 390 pixels later navigation choices are outside the visible strip. |
| Efficiency | 2 | Wide lists fit many rows, but repeated directory details make comparative scanning expensive. |
| Visual economy | 2 | The floating assistant, refresh control and page filters duplicate attention targets. |
| Recovery | 2 | Practice explains its stop conditions. Network recovery is not proven by static captures. |
| Help | 2 | The guide is available, though its floating placement can intersect content. |

### Frontend Design composition review

The map has a purpose-built shape. The referral graphic also earns its space when it explains a decision. Repeated white surfaces around low-information records dilute both. Put a distinct information type in the lead position on each route. Keep supporting details smaller, readable and available without hover.

| Screen | Baseline finding across desktop, tablet and phone | Priority and acceptance test |
| --- | --- | --- |
| Discover | The split view works on a laptop. At phone width, the map and search stack push the scout below the fold. | P1. City selection updates the visible summary. No stale count while data arrives. |
| Opportunities | The list and month view are useful on desktop. Stacked search controls consume much of the phone view. | P1. Show one primary mode switch and a compact filter summary. A calendar selection must survive a width change. |
| Projects | Flat repetitions of review criteria occupy more space than titles and actions. | P2. Lead with task, skill and time. Open one row for acceptance details. |
| Builders | A disabled project chooser and sparse cards compete with the useful skills field. | P2. Make the useful filter primary and explain why the project selector is unavailable. |
| Startups | Wide rows separate company names from actions. The phone view buries evidence below the fold. | P1. Keep employer, city, opening count and a clear evidence action together. |
| Referrals | The graph is recognizable. At 768 and 390 the controls precede the complete log and the floating guide overlaps the graphic. | P0. Users must see the effect of each choice and whether evidence was shared. Ensure an explicit empty state for a scoped employer. |
| Workspace | The graph, setup checklist, map thumbnail and role list compete to lead. | P1. Give each tab one task. Make the next pending approval reachable without scanning the whole page. |

The baseline responsive set covers 1920×1080, 1440×900, 1280×800, 768×1024 and 390×844. Compare it with the new set at identical sizes. Assess focus return and keyboard traversal separately from screenshots.

## Skill compatibility and provenance

The [skills.sh directory](https://skills.sh/) was used for discovery. Installations used the upstream GitHub sources and the Codex skill installer. No project dependencies were introduced for these skills. The existing Anthropic and Taste instruction files matched their pinned upstream contents, so they were preserved. New installations become discoverable by Codex on the next turn.

| Source and revision | Use in this review |
| --- | --- |
| [Impeccable 4.13.16](https://github.com/pbakaus/impeccable/tree/ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f/.agents/skills/impeccable) | Installed the Codex bundle. Used its operating-interface mode and cognitive load rubric manually. No external engine or automated Impeccable score is claimed. |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/379cf5c88b5e7978040eb244b8e1ad684e4e63f6/.claude/skills/ui-ux-pro-max) | Installed its portable SKILL.md, data and Python scripts. The local UX search for keyboard focus emphasized modal focus visibility. |
| [Frontend Design Pro](https://github.com/PGraeff/frontend-design-pro-agent-skill/tree/6555e72f2a172eacdc2fc6b7ffe4f43d2eb89e82/skills/frontend-design-pro) | Installed with Codex agent metadata. The mobile navigation search identified hidden overflow as a review risk. |
| [Anthropic Frontend Design](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) | Existing skill. Used a second pass for hierarchy, visual identity and actionable copy. |
| [Taste](https://github.com/Leonxlnx/taste-skill/tree/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/skills/taste-skill) | Existing skill. Applied its dashboard advice on placing evidence next to decisions. No Claude-specific hooks were required. |

When sources disagreed, the application's security model, consent requirements, platform accessibility and existing brand took precedence. Product dashboards use task-focused density. The user's portfolio supplies a single expressive motif rather than dictating the entire application layout.

## Internal visual review of the first integrated build

These scores describe the **first review pass**, before corrective edits. They are subjective assessments out of 10. A 5 means the workflow has a conspicuous obstacle, 7 means usable with a material limitation, and 9 means polished for the reviewed task. Evidence comes from the 1440×900 and 390×844 captures in `output/qa/review`, initial axe results and the implemented controls. Density measures useful content per view. Functional completeness compares the displayed workflow with the brief, including limitations in the static build. These scores do not certify production readiness.

| Route | Hierarchy | Type | Spacing | Alignment | Color | Density | Responsive | Accessibility | Interaction | Completeness |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Discover | 8 | 8 | 7 | 8 | 8 | 8 | 7 | 6 | 8 | 7 |
| Opportunities | 8 | 8 | 7 | 8 | 8 | 8 | 7 | 6 | 8 | 7 |
| Projects | 7 | 7 | 7 | 8 | 8 | 6 | 7 | 6 | 6 | 5 |
| Builders | 7 | 7 | 6 | 8 | 8 | 5 | 7 | 6 | 6 | 5 |
| Startups | 8 | 7 | 7 | 8 | 8 | 7 | 7 | 6 | 8 | 7 |
| Referrals | 8 | 8 | 8 | 8 | 9 | 7 | 7 | 6 | 8 | 6 |
| Workspace | 7 | 7 | 7 | 7 | 8 | 7 | 6 | 6 | 7 | 6 |
| Mission control | 8 | 8 | 7 | 8 | 8 | 7 | 8 | 6 | 7 | 6 |
| Agent studio | 6 | 5 | 5 | 7 | 8 | 5 | 5 | 6 | 6 | 6 |
| Playground | 8 | 8 | 8 | 8 | 8 | 7 | 8 | 6 | 7 | 6 |
| Knowledge | 7 | 6 | 7 | 8 | 8 | 7 | 7 | 6 | 7 | 5 |

### Findings to verify in the next capture

1. **Shared navigation.** The first axe pass found the icon-only search button lacked a name on all 11 phone routes. This lowered every accessibility score. Give it an explicit name, check keyboard focus return and verify that scrolling the route strip keeps the full selected label visible.
2. **Studio.** All five initial node titles were truncated on desktop. On mobile, stacked controls pushed most of the graph below the fold. Scope label typography to the graph, fit the example to its canvas and retain readable names on zoom or focus.
3. **Knowledge.** Connection names outweighed the section headings. The floating guide competed with right-aligned state text. Keep both label and status visible together, including at increased text size.
4. **Mission control.** Zero and unknown values are visibly distinct. On wide screens, placing search and status on one line would put more events above the fold. Verify a real run, empty results and a failed attempt.
5. **Playground.** The draft and review path are clear. The empty execution stream does not explain what to do after opening chat. Verify the return path, attachment removal and that no prompt text appears in analytics.

## Enterprise interface review

A curated cross-section of 30 public product sites, chosen for relevance to recruiting, team workflows and agent operations. This is qualitative research. No authenticated customer workspace was accessed. Browser screenshots were usable for 23 public pages. Public text informed the remaining seven after timeouts or access screens for Notion, Jira, Asana, Intercom, Salesforce, Workday and Tableau.

| Area | Public references | Design decision |
|---|---|---|
| Navigation and hierarchy | [Linear](https://linear.app/), [Vercel](https://vercel.com/), [Figma](https://www.figma.com/), [Notion](https://www.notion.com/), [Jira](https://www.atlassian.com/software/jira/) | Keep the four frequent destinations on mobile and use distinct shapes for agent tools. |
| Team workflows | [Asana](https://asana.com/), [monday.com](https://monday.com/), [ClickUp](https://clickup.com/), [Slack](https://slack.com/), [Intercom](https://www.intercom.com/) | Keep the next action next to its evidence and name the sender on each message. |
| Recruiting and customer records | [Salesforce](https://www.salesforce.com/), [HubSpot](https://www.hubspot.com/), [Greenhouse](https://www.greenhouse.com/), [Ashby](https://www.ashbyhq.com/), [Lever](https://www.lever.co/), [Workday](https://www.workday.com/), [SmartRecruiters](https://www.smartrecruiters.com/), [Gem](https://www.gem.com/) | Prioritize identity, role, location and availability. Retain details inline, distinguish drafts from messages and require both approvals. |
| Agent operations | [LangSmith](https://www.langchain.com/langsmith/), [Langfuse](https://langfuse.com/), [Langflow](https://www.langflow.org/), [n8n](https://n8n.io/), [Dify](https://dify.ai/), [Retool](https://retool.com/) | Show what a skill match means and which requested skills are absent. Record local timing separately from model activity. |
| Analytics and visual hierarchy | [Datadog](https://www.datadoghq.com/), [Grafana](https://grafana.com/), [Sentry](https://sentry.io/), [Tableau](https://www.tableau.com/), [Metabase](https://www.metabase.com/), [Stripe](https://stripe.com/) | Keep summary counts near filters. Use tint for identity and explicit text for state. |

The job scout ranks indexed roles before samples. Within those groups it ranks exact selected skill overlaps, then alternates employers within a match tier. A missing keyword is not evidence that a person is unqualified. The static employer icons come from public domain favicons using prototype/cache_employer_icons.py. Missing marks use initials. Palette colors are interface accents, not official brand specifications.
