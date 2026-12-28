# Open Agentic Web Challenge submission packet

Updated: 2026-12-28

## Project description draft

**Build4Real** is an open browser agent network for finding work and taking a concrete first step with a team. Its entry agent routes requests to focused directory, task-matching, referral and project agents. Visitors can inspect the network definition and execution trace, watch agent handoffs in a 3D workspace, and explore jobs, companies, events and sample projects. The browser runtime uses a published JSON network and standard web technologies. Visitors can choose a model route or configure their own provider; website actions use typed capabilities and human review for writes. The demo uses fictional profiles and sample exchanges, keeps the public directory read-only, and exposes no private notes in the network manifest. Build4Real aims to make agent collaboration inspectable and useful in the same browser where people discover work.

## Local evidence and screenshots

For a reproducible two-person demonstration, open two isolated browser profiles on the full app. Use fictional data. Create one project opening, apply from the other profile and accept. Open Projects in both windows. Ask the teammate’s agent about review criteria, show the private preview and approve it. Keep the receiving window visible with no active draft. The exact approved exchange appears on its next five-second check. This demonstrates rule-based coordination between a reviewer and one contributor. The public static build cannot run this sequence.

These screenshots were captured from the local app on 2026-12-28. Replace them after the final revision is deployed and recheck that public demo data and routes match.

- [Discover and opportunity search](../research/hackathon-submission/01-discover.png)
- [Live agent handoff in the room](../research/hackathon-submission/02-agent-room.png)
- [Agent network and trace view](../research/hackathon-submission/03-agent-network.png)

The agent-room capture shows a live local job-search flow: the scout leaves its station, checks the catalog, and returns a result. It is not the idle walk demo. Do not present local URLs, local service status, or synthetic event totals as hosted evidence.

## Two-minute browser demo plan

For a static demo, show the map refresh, listing comparison, event draft and tab tracker. For a full app demonstration, start a rebuilt server with migration 0008 before demonstrating profile saves. Use disposable accounts for the referral sequence. The static build cannot demonstrate private server persistence. Distinguish the local rules from model-backed calls and the idle walk demo from task responses.

Keep the finished video under two minutes. Record the browser after final deployment and explain it in your own voice; the challenge requires the entrant to explain the project, not AI-generated narration.

1. **0:00–0:15 — Problem and audience.** Say who Build4Real helps and why connecting a role to a small, reviewable first task matters.
2. **0:15–0:35 — Discover.** Search for a role or skill, open a result, and show the source and task context.
3. **0:35–1:05 — Agent room.** Start a scout or project task. Keep the agent stations and live status visible while the agents move, hand off work and return their result.
4. **1:05–1:30 — Inspectability and consent.** Open the network trace, point out the called capability and result, then show where a person reviews a write or referral before it is sent.
5. **1:30–1:50 — Open web and model choice.** Show the public manifest/network JSON and briefly identify the browser runtime and user-controlled model setting.
6. **1:50–2:00 — Close.** Summarize the specific open building block Build4Real contributes and invite people to try it.

Avoid showing personal data, real API keys, third-party marks, or music without permission. Capture clean app footage and record the entrant's own narration. Publish the video publicly on YouTube and add its link to Devpost.

## Submission checklist

- [x] Public agent manifest, linked network JSON, browser runtime and interaction UI exist in the local build.
- [x] Official Cognizant checker: Stage 1 `PASS` on local app using `--local-site --scripted-only`.
- [x] Local desktop/mobile route checks passed; all 69 JavaScript tests passed; browser agent-floor checks passed at 390 px and 920 px.
- [x] Three local browser screenshots captured for review.
- [ ] Publish the exact final revision at a stable public **HTTPS** URL; do not submit the old deployment until it has been updated.
- [ ] Rerun the official checker against that public URL without `--local-site`; verify its HTTP/model checks and resolve any findings.
- [ ] Capture final screenshots from the public URL.
- [ ] Record the entrant-narrated demo, upload it publicly to YouTube, and add the link.
- [ ] Complete the Devpost description, project/source links, team details and any Otari disclosure if applicable, then submit before **2027-01-11 16:00 UTC**.

The local Stage 1 result is not evidence that the hosted site conforms or that a real provider accepts requests. Deployment, public-URL validation, narration/video, YouTube upload and Devpost submission remain outstanding. See the [challenge requirements](https://github.com/cognizant-ai-labs/agentic-web) and [MVP specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).
