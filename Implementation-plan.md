# Build4Real | First working release

**Updated after reviewing the challenge rules.** The [hackathon release plan](Hackathon-release.md) governs sequencing. Prioritize public HTTPS, model access, consent and conformance before maps and accounts. Steps 1–3 below now have local evidence. Live inference and the public site remain open.

Build on the six-task browser prototype. Keep the free manual path, Cognizant runtime and Rust/Wasm matcher. Work locally with fictional data until the publication and privacy gates pass.

| Order | Deliverable | Acceptance check |
|---|---|---|
| 1 · Two origins | Serve the finder and a fictional partner from separate loopback origins. Give the partner a Rust API, a named browser agent and versioned tasks. | Browser contacts the partner only after approval. No key, profile or chat history crosses in the task request. A denied or offline connection leaves local results usable. |
| 2 · Useful action | Merge partner tasks into the same skill and duration filters. Show source, review criteria and freshness. Recheck a task before saving. | A change in a second tab invalidates a stale selection. Saving stays local and never claims a role. Disconnect removes the partner records. |
| 3 · Agent proof | Validate the partner graph with the official browser runtime and test denial, grounding and rechecks. | Distinguish scripted browser tests from a live provider run. Repeat the existing JavaScript and Wasm checks. |
| 4 · Map and discovery | Build a responsive map/list explorer with city aggregates and a remote-only option. Use Rust, PostGIS and MapLibre under the existing privacy design. | Counts reconcile, unknown locations stay unpinned, and keyboard-only discovery works without tiles. |
| 5 · Accounts and collaboration | Add authenticated profiles, project briefs, role applications, team review and contributor credits. | Role races, consent withdrawal, tenant isolation and recovery drills pass before real data. |
| 6 · Submission | Deploy approved HTTPS origins, run official conformance tests and a live cross-site agent journey, then capture screenshots and an entrant-narrated demo. | Published URL, working provider, evidence of reuse, accurate demo and license review. |

The first implementation increment covers the local two-origin flow. Later milestones stay behind the checks in [release-checks.csv](release-checks.csv). Keep the local partner state disposable. Do not expose demo controls on production endpoints.
