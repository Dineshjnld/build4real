# Workspace architecture and operation

## Paths and trust boundaries

- prototype/workspace.js owns navigation. assets/lab.js mounts per-view modules, drops event subscriptions on route changes and keeps up to 200 activity records in tab memory. The activity stream is a diagnostic aid and has no durable audit guarantee.
- assets/mission-control.js inspects public files and links check results to the network. The browser network routes navigator to directory_scout or matcher, then to the local read tools. Referral practice uses browser rules. Member history comes from the authenticated application. The published network cannot grant consent.
- assets/flow-studio.js renders a directed graph with SVG edges and native controls. The runner uses bounded local tools and pauses for decisions. Drafts transfer to chat for review. Studio graphs are separate from the published network.
- Guest versions disappear on reload. Member saves use GET and POST /api/studio through the Rust service in prototype/server/src. studio.rs validates the shape, allowed fields, size, topology and version count. Treat exports as private and never store credentials in a flow. Database changes are additive.
- Knowledge uses local keyword matching over up to eight 128 KiB text files. Removing a file does not revoke text already copied elsewhere. Review each excerpt before sending. Playground response formats are instructions, without schema enforcement.
- assets/team-room.js uses existing session-scoped project permissions. No concurrent document editing, organization-wide roles, remote agent deployment, hosted vector search or public MCP facade is provided.

## Local setup

Use Node 22+, Python with Playwright Chromium and the existing Windows Rust/PostgreSQL development environment. For the full app build with cargo build --locked --manifest-path prototype/server/Cargo.toml. Run python prototype/server/src/studio_check.py --serve 8758 with the same CARGO_TARGET_DIR. This isolated launcher omits the developer model credentials. Use the existing application launcher for configured model services.

For the static preview run node tools/build-public.mjs. Publish only dist after approval. Keep real profile and referral services separate. Hosting needs public CORS on the discovery JSON and frame access for the generated empty action bridge alone. Verify host-specific rules on HTTPS. The Vercel configuration has not been deployed.

## Network release procedure

Use Cognizant agentic-web revision 59efd7299d35fc4b49153d3c8436178a2c523254 in research/cognizant-check with conformance and skills/agentify-website available. Edit prototype/build4real.hocon and agent-manifest.json together. Regenerate with the first command below without --check, then verify. Run the server and checks in separate terminals.

~~~powershell
$d='research/cognizant-check/skills/agentify-website/scripts'
node "$d/build_network.mjs" prototype/build4real.hocon --manifest prototype/agent-manifest.json --check
node tools/build-public.mjs
node "$d/serve_site.mjs" dist --port 8760
node "$d/check_partner.mjs" http://127.0.0.1:8760/build4real --origin http://localhost:8081
node research/cognizant-check/conformance/check_site.mjs http://127.0.0.1:8760/ --local-site --scripted-only
~~~

The bridge registers no actions. A partner can load the definitions but cannot use the local directory, task reader or member data. The development manifest retains a loopback peer for local experiments. The static exporter clears that allowlist. Generative CRUSE rendering is off.

## Referral dashboards and assistant

On Referrals choose Find a referral or Give referrals. Requests contains pre-approval screening. To approve shows unresolved decisions for the current person after screening. Inbox contains only threads with a server-issued peer after mutual consent. A referral is an introduction, not an application or a promise of employment.

Run my agent reloads directory data and the member snapshot. The normal local origin on port 8746 can also request a board sync from the existing 8748 service. Other origins use saved feeds. The summary identifies the source. Matching tests offers against enabled skills, reported years, keyword, offer availability and prior contact. A role without an accepting member offer is not a referral. Preview and consent are required before disclosing the project and each answer. A missing note cannot be generated. Real employee affiliation remains unverified in this local prototype.

Ask AI has a local Actions & approvals mode. Use the role switch or type my requests, referrer approvals, my inbox, run my agent or jobs Python. The local command parser opens controls. Only the user can submit the review forms. A public text excerpt can be added to an unsent provider draft after preview. Optional dictation can use the browser speech service. Other workspace tools open their own views. The assistant does not have blanket authority to operate the application.

Run python tools/check-referral-home.py with the isolated server on 8758 for a two-session test. Run python tools/check-assistant.py for keyboard, job lookup and attachment handoff on phone and desktop. These tests use no paid model.

## AG-UI referral runtime

The browser loads prototype/assets/ag-ui.js on demand. Its source is tools/ag-ui/adapter.mjs. This uses the official @ag-ui/client AbstractAgent and @ag-ui/core event types with an in-process RxJS observable. The transport is local. The existing Rust endpoints remain responsible for identity, grants, access and the two-person chat gate. The existing EventSource connection invalidates member data independently.

Each scan emits a run, named steps, aggregate state snapshots and a terminal event. The dashboard shows the last scan and Mission Control records step durations. The assistant requests and permissions view, demo exchanges and explicit referral form submissions use the same adapter. Only whitelisted names and counts are emitted. The adapter does not receive project text, prompts or private message bodies as protocol input. A failed submission is never retried automatically. Model chat remains on the Cognizant runtime.

Rebuild from the repository root with npm ci --prefix tools/ag-ui --ignore-scripts, then node tools/ag-ui/build.mjs. Run node --test tools/ag-ui/adapter.test.mjs and node tools/build-public.mjs. The committed browser bundle lets static builds run without a package install. Rebuild it whenever the adapter changes. Dependency notices ship alongside the bundle. The two supplemental Protobuf licenses come from [Buf Protobuf-ES](https://github.com/bufbuild/protobuf-es/blob/v2.17.0/LICENSE) and [Protocol Buffers](https://github.com/protocolbuffers/protobuf/blob/main/LICENSE).
