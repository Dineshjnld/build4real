# Build4Real

[Public challenge demo](https://build4real.onrender.com/#world) · [Live account app](https://build4real-app.onrender.com/#world) · [Judge walkthrough](docs/judge-testing-guide.md) · [Network manifest](https://build4real.onrender.com/agent-manifest.json)

Open the **Opportunity Map** to explore Hyderabad. Use the city directory for approximate area matches and curated office pins. Browse jobs and events in the list view if the 3D map is unavailable. See [map setup and limits](docs/map-workspace.md).

Use **My Agent → Plan** to try the public agent network without an API key. The map’s **Browser AI** panel offers SmolLM2 135M as a 92 MB download for on-device fit explanations. Use the account app for private Inbox conversations, referrals, team applications, and optional Telegram linking.

Build4Real connects finding work with building something together. Start with a skill, find an opening with a clear first task and a reviewer, then use a private team discussion to agree on the work and share progress. Builders decide whether to list a profile. Both people approve a referral before chat opens. [Explore a sample project](https://build4real.onrender.com/#projects/example-1) to see a fictional review and practice an application without sending it.

In the local app, [try a match](http://127.0.0.1:8746/#home/match) to compare a skill with open tasks and listed builders. [Network](http://127.0.0.1:8746/#mission) shows the network, timing, outcomes and errors. **Run demo exchange** walks through a fictional conversation between two agents. [Messages](http://127.0.0.1:8746/#messages) separates private discussions, referral chats and agent activity.

Use fictional profile data when testing. Area pins are approximate, and city-level job listings do not establish an office assignment. Check availability and worksite details with the employer.

## Personal agents

In the full app, open **Projects → Event teams** to create a private group for 2–12 people. Share the invitation code privately. Invitees can preview the team and decide whether to share their alias and role. The lead can set a milestone, replace the code or close the group. Refresh to see roster changes. Migration 0009 is required. Run `python prototype/event_team_check.py` against the local development server to test four temporary profiles.

The full app supports explicit **Save to profile** and **Merge saved plan** in My plan with migration 0008. The public static site retains tab-only tracking. Event details include an editable team invitation draft. No registration or invitation is sent.

Signed-in visitors opening the full app at its root start on the map. Open **Map scout → Refresh matches** to review available snapshot counts in **Scout activity**. A compass highlights visible matching cities when motion is enabled. Open a job or project from Discover to compare your own entries with listing facts. Bookmark an item and open **My plan** to record progress, a follow-up date and notes until reload. See [workspace behavior and limits](docs/map-workspace.md).

Open [My agent](http://127.0.0.1:8746/#agent). Guests can try a name for this page session. Every local profile gets an agent with the same display alias. Select one of four 3D workstations by mouse, touch or keyboard. Pause motion or use the interactive still view when WebGL is unavailable.

[Plan a contribution](https://build4real.onrender.com/#agent/plan) with Python and 30 minutes, then change the limit to 90 minutes. The first run stops when there is no fit. The second uses the matching task ID and revision to check the brief and choose a practice referral question. Local rules select read-only tools in the loaded Neuro-SAN network. Ask AI uses the configured model for routing. [Network](https://build4real.onrender.com/#mission) distinguishes the configured paths, practice steps and observed calls. See the [challenge submission guide](Hackathon-release.md).

- Ask “Remote React jobs”, “Why job 1?” or “My team tasks”. The assistant uses local rules and catalog snapshots. Turn on matching preferences to rank jobs against saved skills and experience. Use **Access** to manage background checks while the local service is running.
- [Exchanges](http://127.0.0.1:8746/#agent/exchanges) lists participant-authorized conversations. On an accepted project, a member can preview a question and a response computed from the shared task, status or criteria. The member must confirm before posting the exchange. The response represents the project brief and does not imply a teammate reviewed it.
- A referrer can ask about testing, debugging or ownership. Preview the matching private note before approving a reply, or skip the question. Aliases remain hidden until both people approve the introduction.
- The [activity log](http://127.0.0.1:8746/#agent/log) keeps up to 80 action summaries in session storage for the current tab. Refreshing also loads available referral events and scheduled checks from the local workspace. Clear tab log removes browser summaries. The original messages stay in their authorized conversations. Private chat prompts are kept in memory until cleared, reloaded or the profile changes.

## Try the public demo

[Open Build4Real](https://build4real.onrender.com/) · [Explore startup careers](https://build4real.onrender.com/#startups) · [View the agent manifest](https://build4real.onrender.com/agent-manifest.json)

The static build serves the map, company directory, opportunities, browser-based search and a read-only workspace. Projects and builders use fictional examples. City suggestions cover directory cities. Listings come from snapshots, so roles and events can disappear when freshness checks expire. Confirm availability with the original source.

On Render, create a Static Site with the build command `node tools/build-public.mjs` and publish directory `dist`. On Vercel, import the repository root using the Other framework preset. The included `vercel.json` builds the same directory. No environment variables or developer keys are needed. Live chat requires a visitor-configured provider and may incur provider charges. Profiles, passkeys, applications, private referrals, scheduled updates and local service integrations require the full app.

In the hosted demo, open **Ask AI → AI model settings**. Select a provider, review its model and destination, then enter your key in the password field and select **Save and start**. The browser saves this key in site storage. Use a trusted device and a restricted key. Otari and OpenRouter also offer sign-in. Never paste keys in the chat.

The hosted Docker app requires externally provisioned PostgreSQL with TLS. See [database setup and free-tier limits](docs/database.md) before configuring another service.

To verify a public build locally with Node.js and Python Playwright with Chromium installed, run these commands from the repository root.

```powershell
node tools/build-public.mjs
python tools/check-public.py
python tools/check-collaboration.py
```

## Run the full app on Windows

Use PowerShell with Python, Rust and Cargo, PostgreSQL 18 command-line tools and [uv](https://docs.astral.sh/uv/) on your path. Run these commands from the repository root. The geographic index builders download public GeoNames datasets on first use.

The local shortlist and basic map planner work without an AI provider. The dedicated Python SDK environment below is optional and enables model-backed scout, navigation and query interpretation routes.

```powershell
Set-Location prototype
uv venv --python 3.12 "$env:LOCALAPPDATA/Build4Real/agents-env"
uv pip install --python "$env:LOCALAPPDATA/Build4Real/agents-env/Scripts/python.exe" -r agent-requirements.txt
python build_india.py
python build_world.py
cargo build --locked --manifest-path partner/Cargo.toml
cargo build --locked --manifest-path server/Cargo.toml
python run_local.py
```

Open [Discover](http://127.0.0.1:8746/#home), [Map](http://127.0.0.1:8746/#discover), [Opportunities](http://127.0.0.1:8746/#opportunities) or [Workspace](http://127.0.0.1:8746/#workspace). On later starts, run `python run_local.py` from `prototype`. Ctrl+C stops the web services. To stop the private development database, run `python devdb.py stop` in the same directory.

Try **Python and SQL jobs in Hyderabad**, **companies hiring Python engineers**, or **online hackathons this week**. Select a result to see the matching fields and original source. Compare two or three jobs, or bookmark listings in **My plan** until the tab reloads.

With Node.js 22+ available, the launcher also starts a read-only search index on `127.0.0.1:8749` over the app's public endpoints and snapshots. It checks for updates every 30 seconds. The static demo and browsers without this service use a Web Worker running the same search logic. See [search setup](prototype/README.md#discover-search) for details.

Browsing and local search work without a model key. Live inference is optional and may incur charges. Keep keys and local databases outside the repository. See the [setup guide](prototype/README.md) for configuration and test commands.

## Verify the project

From `prototype`, run `npm test` for discovery search and the task matcher and `python startup_data_check.py` for the directory snapshot. The [conformance report](research/conformance/README.md) covers the local and deployed HTTPS checks.

## Project guide

- [Application and developer guide](prototype/README.md)
- [Agent manifest](prototype/agent-manifest.json) and [network definition](prototype/build4real.network.json)
- [Directory coverage and source attribution](prototype/Startup-coverage.md)
- [Architecture](Build4Real-Architecture.md) and [system design](System-design.md)
- [Account security](prototype/Account-security.md) and [privacy planning](India-privacy.md)

Planning documents include proposed features. Consult the implementation and tests for current behavior. Bundled third-party software, fonts and datasets retain their respective licenses and attribution notices.

## License

Original Build4Real code is licensed under [Apache 2.0](LICENSE). Third-party code, data, fonts and other assets remain subject to their own licenses and notices.
