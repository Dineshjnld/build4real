# Build4Real | Browser prototype

See [startup map coverage and refresh instructions](Startup-coverage.md).

Open the [field guide](http://127.0.0.1:8746/assets/start.html) after starting the local app. See the [design system and verification guide](Design-guide.md) and [capability audit](PRODUCT-AUDIT.md). Use Ctrl + . or Command + . for the global shortcuts dialog.

## Discover search

[Discover](http://127.0.0.1:8746/#home) is the starting view. Press `/` to search, use the arrow keys and Enter for suggestions, or select a city. Under **All cities**, use the list or the **3D globe** to choose a city. Drag to rotate, use the zoom buttons, or use the left and right arrow keys and Enter. The list works without WebGL. The detailed [Map](http://127.0.0.1:8746/#discover) retains its original URL.

`python run_local.py` starts `search-server.mjs` when Node.js is available. To add the index to an already running app, run `npm run search` from `prototype`. The [health endpoint](http://127.0.0.1:8749/healthz) shows the snapshot age and record count. The service reads public snapshots, openings, employer and event submissions approved for the directory, and the public referral catalog. It keeps the index in memory. A search never reads workspace profiles, screening answers or private preferences. Static builds load the same engine in `assets/explore-worker.js` with sample projects and public files only.

Search uses deterministic word matching, aliases, city names, format, time and experience constraints. For example, `Python or Java engineer jobs` requires **engineer** and either language. `Companies hiring Python and SQL` requires both skills on the same posting. Results prioritize title and skill matches, with a small preference for listings that state their requirements. Open a result to inspect its source and match explanation. A correction is offered as a new search. Empty results keep the request intact. Run `npm test` to check the query engine and task matcher.

## Full local app

Creating or deleting a demo profile resets the current tab’s Ask AI conversation, execution trace and guide drafts. If an answer is still running, the page reloads to prevent later output from crossing into the next session. This cannot recall messages already sent to a provider.

For general Ask AI chat, **Review chat** displays your message and the model destination. **Cancel and edit** or Escape retains your draft. **Allow once** sends the displayed message to the named provider for this turn only. One reply may require several model calls and include conversation history or public tool results. This review applies to the Ask AI text box. Separate model tools have their own controls.

In Ask AI try **My shared answers**, **My inbox**, **My alerts** or **Pending approvals**. Check for **Private workspace · No model call** before opening the view. Use the controls there to review and confirm any changes. The command filter recognizes specific English phrases. Keep private information out of general model chat.

Search Workspace for **My shared answers** to review outgoing screening answers on retained requests. Open a specific answer to read it. **Withdraw answer** requires confirmation and keeps the private note, project summary and chat. The recipient may already have read the answer. Closed or deleted requests are outside this view.

If a referral question has no saved answer for the selected project, choose **Add private note** after previewing. This works for primary and additional skills. Saving updates private memory and leaves the question unanswered. Preview again to check your exact words, then share or skip. To replace existing notes on additional skills, use **Skills** and review the withdrawal warning.

In Workspace with job matching enabled, search for a role and expand **Check my match**. The panel explains which enabled skills met the experience range and whether your keyword affected ranking. Missing experience ranges require employer confirmation. A job pick does not establish referral eligibility.

Use **More** to open Workspace, Startups, Builders or any agent tool. Navigation stays across the top on desktop. On phones the navigation bar is at the bottom, **Map** is under **More**, and the button beside the logo toggles the bar. Open the guide for editable suggestions and optional voice. See [Guide controls and performance measurements](Guide-and-performance.md) for the six page guides, related skill searches and what stays local.

In **Discover**, focus a discovery agent to highlight matching visible city pins and open **View checks** for the scope. In **Ask AI**, try “Compare Kakinada and Nellore” or “Watch jobs in Kakinada and Nellore”. The local map preview accepts up to five indexed cities. Only a confirmed [schedule](Scheduled-checks.md) starts recurring checks. Use **Back to Ask AI** to return to the draft.

Open [Discover](http://127.0.0.1:8746/#discover) for the map. Choose a city order, then hover or focus a city to highlight its visible pin or cluster. Selecting the city opens the existing map search. The role ranking counts indexed jobs. The listing order counts entries in the selected map layers. The **Hiring only** filter excludes samples. Verify listings on the employer site before acting.

Use [Workspace](http://127.0.0.1:8746/#workspace) with fictional data. Choose **Access** to manage job ranking, referral checks, private drafts and individual project notes. The [scout guide](Scout-interface.md) explains the API, how disclosure withdrawal works and what still needs testing.

Press **Ctrl + K** or **⌘ K**, or tap the list icon beside the Workspace search field. Type a city or skill and use the arrow keys and Enter to choose a command. The [command finder](Workspace-commands.md) also leads to permissions, runs and your approval inbox.

Use the shield under **Account** to add an optional local passkey, return to a profile, inspect devices and sign out. [Account and security](Account-security.md) covers the localhost prompt, the seven-day demo lifetime and the 12-hour limit for verified sessions. The server stores the public credential. The authenticator manages its own copy.

After creating a profile choose **Start in** next to Workspace. **Overview** shows your scout, **Job picks** opens skill-based suggestions, **My offers** opens your referral offers and **Inbox** opens your private conversations and requests. **Projects** brings your projects and team applications to the top. **Startup** brings your company and review status to the top. Choose **Save view**. The setting belongs to your profile and affects the next ordinary visit. An explicit referral link takes priority. You retain the same access to other sections and tools.

Under **Access → Scheduled checks**, choose **Schedule** for job matches or referral matches. Choose up to five indexed cities or all cities, set a frequency and confirm. Keep the local server running. The browser may be closed. Select **View alerts** or search Workspace for “my alerts” to review new matches. The [scheduling guide](Scheduled-checks.md) covers pause, removal, source controls and recovery checks. No schedule is enabled by default.

You can also use **Workspace → Map**, select a city and review a job or referral schedule. Try “Watch jobs in Kakinada” or “Monitor referrals in Nellore” in the Workspace search box. Commands only open a preview. A city change requires confirmation and replaces the current schedule for that tool. Escape cancels the editor and keeps the map filters.

### India search and career agent

Run `python build_india.py` from this folder before first use. It builds %LOCALAPPDATA%\Build4Real\india.sqlite from the [GeoNames India extract and admin codes](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It reuses cached IN.zip and admin1CodesASCII.txt files in research, named india-geonames.zip and admin1.txt respectively. The index normalizes aliases, joins available district labels and omits abandoned, historical and destroyed populated places. The 2026-12-20 snapshot has 549,026 populated-place records in 36 regions. These approximate points do not establish boundaries or completeness. Online listings have no inferred physical address.

Choose Search India, enter a locality and select the intended district. Tap the map to find nearby named places. Distances use a spherical calculation to published city centres, not road routes. Radius search checks the current public directory.

### Private referral workspace

Open [Workspace](http://127.0.0.1:8746/#workspace). Use fictional adult profiles in separate browser contexts. Browsing the directory, searching the dashboard, matching, screening and private chat work without any model key. Try “Python roles”, “My job picks”, “Review questions” and “Explain matches”. The dashboard recognizes a limited set of read-only commands. The separate Ask AI interface can invoke model services.

1. One profile offers an indexed employer listing or a clearly labeled sample role, selects a required skill, sets minimum years and optionally chooses a testing, debugging or ownership question.
2. A second profile saves a matching keyword, skill, years and project. Optional notes remain private. Example values are Trainee, Python and one year for the sample Software Trainee role in Vijayawada.
3. Review the initial disclosure of the project and years. Sending a request creates the thread. A provider-selected question automatically appears in the thread. The applicant can privately preview an exact saved answer or skip. A missing note produces no draft.
4. Both members separately approve after the optional question is resolved. Only then can they access aliases and chat. An introduction does not submit an application. Closing a request removes it for both people. **Edit preferences** preserves approved conversations, additional skills, tool choices and schedules. Changing primary evidence withdraws the old disclosure. **Forget preferences** deletes all outgoing introductions. Pausing retains prior disclosures and conversations and blocks new matches and sharing of follow-up notes.

The demo implements a deterministic typed exchange. Provider rules travel through the local service to the applicant browser. The browser retrieves a single scoped field to prepare a draft. The server rechecks membership, revision, decision and question before resolving the answer from the stored record. Self-reported notes and employer affiliations are unverified. Demo data is stored in the local database and visible to its operator. Never enter personal information or keys into example fields.

| Private route | Purpose |
|---|---|
| GET /api/referrals | Refresh the signed-in member's offers and conversations |
| GET /api/referrals/catalog | Read indexed employer roles eligible for the local demo, their source links, skills and experience ranges. No sign-in required. |
| GET /api/referrals/stream | Same-origin SSE invalidations, with no application data in the event body |
| GET /api/referrals/evidence?topic=testing | Read a single private note for preview. The editor can omit the topic to read its owner's notes. |
| GET /api/referrals/city?city=Vijayawada&skill=Python | Minimal match count and up to twelve job summaries for the map |
| POST /api/workspace | Consent-gated operations including agent_memory, set_matching, set_tool, edit_note, delete_note, save_schedule, pause_schedule, remove_schedule, read_alerts, offer_referral, request_referral, respond_screening, revoke_answer, approve_referral, referral_note and close_referral |

PostgreSQL sends invalidations after commit to one listener per service instance. The service sends a generic sync signal to the affected member's open workspace sessions. The browser makes an authenticated read on connect, reconnect or change. It defers updates while an editor is open. Manual refresh remains available. See [requirements and local verification](../REQUIREMENTS.md).

### Workspace interface and visual assets

Open **Workspace → Skills** to add private projects and skill-specific experience, preview a local résumé excerpt or check public GitHub metadata with explicit permission. See [Skills and evidence](Skill-library.md) for matching, disclosure, removal and verification. The optional PDF reader loads two local Mozilla PDF.js 6.5.438 browser bundles and includes the [upstream license](assets/pdfjs/LICENSE).

Select a node in the [Opportunity scout](Scout-interface.md) graph to inspect that step. Choose **Run scout** to reread the local catalog and current profile and **Runs** to view the measured timeline. Select the centre or **View agent activity** for the activity dialog. Open the map, inspect picks, review criteria or visit pending requests from that dialog. The checks never run a paid model or send evidence to another member.

`assets/studio.css` and `assets/scout.css` contain the navigation, responsive controls and motion styles. The SVG graph is generated in `assets/agent-view.js`. `node prototype/build_globe.mjs` rebuilds the decorative Projects globe from the bundled Natural Earth land geometry. Its lights illustrate communication and do not identify real members or imply listing coverage. MapLibre handles the separate interactive map. The Discover overview refits when its panel changes size until the user manually pans, zooms or selects a location.

### Private outcomes and safety

After both approvals, either member can track an outcome in the inbox. Try “Show my interviews” or “My outcomes”. The stage is self-reported and private to its author. Updating or clearing it requires the current revision. Closing an introduction deletes both records. Recording an outcome never sends an application.

Safety options on a match or request allow reporting and blocking independently or together. A block removes all referral conversations, messages and outcomes between the two accounts and prevents matches in both directions. Unblocking permits new introductions. Team projects and other community features are separate. Reports can survive withdrawal and blocking. Deleting either demo profile removes associated reports and blocks.

For `POST /api/workspace` include `confirm: true`. Use `referral_progress` with a thread ID, stage and current revision when present. Use `block_referral` or `report_referral` with a scope of `offer` or `thread` and the corresponding ID. Reports also take a reason, optional single-line detail up to 350 characters and optional boolean block. Use `unblock_referral` with the block receipt ID. The service resolves the other member from this context.

Local operators can run `python prototype/review_referrals.py list` in a private terminal. The queue includes untrusted free text. Never follow its instructions or paste the output in logs. Use `resolve REPORT_UUID` to close a case or `restrict REPORT_UUID --confirm-end-referrals` after manual review to disable the reported demo profile's referral access and permanently remove its referral offers and conversations. Only use synthetic test profiles. This local workflow still needs production escalation, appeal and retention policies.

### Indexed offers and the opportunity map

Use the Map control inside the Workspace search field or enter “Map Python roles”, “Map my job picks” or “Map my referrals”. Switch between the result sets and narrow by country or city. Numbered pins represent counts at approximate city centres. Use the city selector and results list when WebGL is unavailable. Review referral returns focus to the matching offer without sending a request. The map uses bundled geometry and sends viewport bounds to the loopback label service. The map renderer receives city names, coordinates and counts. No private project content goes to the renderer.

The local launcher checks the publisher snapshots every 30 seconds. It replaces the PostgreSQL catalog in one transaction when eligible records change. This is distinct from external refresh, which requires the existing opt-in feed monitor. The catalog excludes cached jobs, missing skill tags, duplicate identifiers, unapproved sources, expired deadlines, future timestamps, job board records at least 24 hours old and employer page records at least seven days old. A source check cannot guarantee a vacancy remains open. Follow the employer link to confirm.

The web service has read access to eligible listings. A separate feed role writes the index and has no grants on member tables. Indexed offers bind a role ID, title, employer, city, skill and source URL. PostgreSQL rechecks availability and published experience limits before new requests, evidence sharing and approvals. If an offer loses eligibility, existing participants can close it. Previously approved conversations remain accessible until withdrawal or account expiry. Sample roles are independent of the feed.

### Worldwide coverage

Run `python build_world.py` before launching for the first time. This builds world.sqlite in the same local directory, plus the country selector data, using [GeoNames](https://download.geonames.org/export/dump/) cities500, countryInfo and admin1CodesASCII under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It excludes retired codes CS and AN. On 20 December 2026 the snapshot had 237,864 records and 250 country or territory entries. AQ, BV, HM and UM have no indexed populated places in this extract. Coverage does not imply that every settlement or employer is included. The overview uses a capital or a large city as its initial centre.

Use the country filter across Discover, Opportunities, Projects and Startups. Online opportunities are independently selectable. Personal workspaces stay unfiltered. The location picker under a listing form supports country search. Locality IDs resolve on the Rust server using the read-only indexes. Run `python world_check.py` to verify country coverage and a temporary synthetic listing with the local app running.

The optional Astra navigator calls a locality lookup tool and returns a suggested search radius. The separate Astra career agent calls a server-side role filter. Both use gpt-6.3-astra, receive the submitted query, and have no publishing capability. The seven city-role records include one role with two locations. The sources are [SandSpace](https://www.sandspacetechnologies.com/careers), [Fluentgrid](https://fluentgrid.com/jobs/database-engineer-postgresql/) and [Skyroot](https://www.skyroot.in/careers). Listings are a manual snapshot, not a live vacancy feed. Run `python india_check.py` for local checks. Appending `--live` or running `python scout_check.py` incurs model usage.

Offline shortlist parsing and basic map planning use deterministic local Python and need no agent SDKs. Install the optional provider SDK environment below only for model-backed scouting, navigation and query interpretation.

```powershell
uv venv --python 3.12 "$env:LOCALAPPDATA/Build4Real/agents-env"
uv pip install --python "$env:LOCALAPPDATA/Build4Real/agents-env/Scripts/python.exe" -r agent-requirements.txt
```

The launcher detects the Windows environment and starts the loopback city service on 8748. Run `python city_check.py` with the app running. Offline search uses bounded deterministic parsers and stays available without model providers. OpenAI Agents SDK and Google ADK are loaded only for their explicit provider-backed routes; local planning does not import them.

In Discover, use “online hackathons” for local search. Optional OpenAI and Gemini modes send search text with a fixed city and category catalog to the selected provider. Models return structured filters. The browser calculates counts from listings and never takes URLs from model output. Use fictional queries only. The planner allows four attempts per minute and twelve per hour per service process, separately from the chat gateway. These are request limits, not monetary caps.

OpenAI uses the same local key file as chat. The Google ADK adapter reads GEMINI_API_KEY from %LOCALAPPDATA%\Build4Real\gemini.env only if Gemini is selected. Gemini inference remains unverified. Run `python planner_check.py` for local mode or append `--live` for a billable synthetic OpenAI comparison.

## Opportunities

Run `python sync_events.py` or use Check sources in Opportunities to update the local public schedule. The importer reads the [Codeforces contest list](https://codeforces.com/api/contest.list?gym=false) and the first pages of open and upcoming [Devpost hackathons](https://devpost.com/hackathons). It excludes invite-only Devpost events, unrecognized links, non-online Devpost venues and duplicates. Codeforces contest starts are shown in the browser time zone. A listed contest does not guarantee admission. Devpost submission dates have day precision, so users should verify exact dates and eligibility at the source. The page ignores imports older than 24 hours.

Open Discover and select Event finder. Use local presets or optionally send a short request to Astra. The model selects category, theme, duration, date horizon and weekend constraints. The browser applies these to current local records. A day horizon uses contest start or submission deadline. For day-only submission windows this is midnight UTC on the last day. Duration and weekend filters omit events with missing duration or exact start, respectively. No signup occurs. Run `python events_check.py` for offline fixtures and browser tests against the current snapshot. Add `--live` to refresh public schedules and `--astra` for a billable model test. Live browser expectations depend on available contests and themes.

Open [Opportunities](http://127.0.0.1:8746/#opportunities) to search ten categories by organizer, title, city or Online. Team projects remain available under Projects. Submit an official HTTPS link and a local application deadline. The server stores timestamps in PostgreSQL and excludes expired and unapproved submissions. Withdraw a submission in Workspace.

Review locally using `python review_startup.py --events list`. Verify the organizer, link destination, location, category, dates and eligibility independently before using `python review_startup.py --events approve LISTING_UUID`. Use reject to remove approval. Run `python opportunity_check.py` to exercise the local review cycle with synthetic data. The two curated online listings in workspace.js use [Devpost rules](https://cognizant-agenticweb.devpost.com/rules) and [Microsoft Imagine Cup](https://imaginecup.microsoft.com/en-us). The date-only listing uses a UTC day cutoff for display. Confirm its exact deadline on the organizer site.

Owners can opt into project hub display after publishing and remove it from Workspace. Visible Discover tabs refresh every 15 seconds. City points are approximate. Company links are manually selected public pages, with no claim of partnership or current vacancies.

Run these commands from this folder with Rust, Python 3, and PostgreSQL 18 command-line tools including initdb and pg_ctl on PATH. The local demo starts a separate loopback database on port 55476. Keep its data and credentials under the current user's local application data directory.

```powershell
cargo build --locked --manifest-path partner/Cargo.toml
cargo build --locked --manifest-path server/Cargo.toml
python run_local.py
```

Open [Projects](http://127.0.0.1:8746/#projects) to publish a fictional volunteer brief. Use a separate browser profile to find it in [Discover](http://127.0.0.1:8746/) by skill and duration and select Review opening to apply. Select Refresh in each workspace to see the other person's latest changes. The map and AI finder currently search the sample catalog only.

For optional live inference the Rust service reads OPENAI_API_KEY from the first line of %LOCALAPPDATA%\Build4Real\openai.env. Keep this file outside the web directory. Live prompts go to OpenAI and may incur charges. Use fictional data only. The manual workflow needs no key.

Run checks in a second terminal with requests, Python Playwright and Chrome installed.

- `python workflow_check.py` checks permissions, concurrent acceptance, contributor replacement and credit controls.
- `python community_check.py` exercises two isolated Chrome sessions, including mobile layout, revisions and profile deletion.
- `python -X utf8 live_check.py --peer` uses real model calls with synthetic inputs.

Ctrl+C stops the web services. Run `python devdb.py stop` separately to stop PostgreSQL. Data persists across restarts. Demo profiles expire after seven days. New demo profiles created under demo-v2 are automatically removed from the live database after expiry. The Rust service checks on startup and every minute while running, removing up to 100 per batch and retrying full batches after one second. Workspace allows early deletion. Earlier demo-v1 profiles are excluded from automatic removal. Delete them in Workspace before expiry. The seven-day demo policy applies to fictional testing only. Production retention, holds, backup erasure, authentication and recovery remain separate release gates.

## Hosted Postgres configuration

The Docker app no longer starts PostgreSQL inside its container. It requires `B4R_DB` (or `DATABASE_URL`) to point to an externally provisioned PostgreSQL database and requires TLS. Its Rust process still must connect as the restricted `b4r_app` role. `B4R_FEED_DB` is optional and uses the separate `b4r_feed` role to refresh only the public referral catalog. Moderation credentials are never passed to the application process.

For a new database, run `python provision_db.py` once from a trusted operator environment with `B4R_MIGRATION_DB`, `B4R_APP_DB_PASSWORD`, `B4R_REVIEW_DB_PASSWORD`, and `B4R_FEED_DB_PASSWORD` set there. The migration URL must be TLS-enabled and its login must be allowed to create roles and schema objects. The script creates restricted roles and applies numbered SQL migrations with checksums. It does not seed sample profiles or projects. Do not put the migration URL or role passwords in the web service environment. Configure the app with the `b4r_app` URL and, when catalog refresh is wanted, the `b4r_feed` URL. Use provider-managed secret settings; never commit these values.

The Render runtime accepts a same-region internal Postgres URL with `sslmode=require`; use `verify-full` when the database provider supplies a CA chain supported by the runtime. The application fails closed when the URL is missing or permits plaintext fallback. Free database plans have lifecycle and availability limits; see [database and recovery notes](../docs/database.md) before using one for persistent accounts.

Run `python retention_check.py` against the local Rust app to test expiry using three unique synthetic profiles. The test waits up to 80 seconds for the running cleanup worker. It changes only the synthetic records' timestamps and cleans up its own fixtures.

## Local startup review

Use **Check job boards** on Startups to refresh the five public [Greenhouse job boards](https://docs.greenhouse.io/job-board.html) configured in sync_jobs.py. The local service rate limits refresh attempts to once per ten minutes per process. For initial setup run `python sync_jobs.py`. This only requests public job data from the fixed board endpoints. No profile, search text or application is transmitted. A failed board is flagged and excluded from the refreshed data. Imported postings are hidden after 24 hours without a successful refresh. The curated employer records and manually reviewed community listings are separate.

The importer accepts direct board URLs with a matching posting ID and an identifiable supported city. It omits country-only remote listings. Skills are mentions in posting text. Imported experience bands are unknown and excluded when the career agent is asked for a specific number of years. Use `python jobs_check.py --live` to refresh the public data and test mobile search. The fixture also exercises failed boards, duplicate roles, unapproved links and expiry.

Discover includes a local Natural Earth overview. The Street detail switch loads the [OpenFreeMap Positron style](https://openfreemap.org/quick_start/) and requests vector tiles for the visible area. These requests expose the viewer's IP and map area to the service. No startup address or user location is inferred from a city marker. Run `python prototype/streets_check.py` from the repository root to test opt-in, remote tile rendering, provider failure and local reset. This check contacts OpenFreeMap for a fixed demonstration city.

Open [Startups](http://127.0.0.1:8746/#startups) and choose List a startup. Each demo profile can submit one company. Pending submissions are visible to the submitting profile and the local database operator. Withdrawal deletes the submission. Replacing it requires a new review.

Run `python review_startup.py list` on the local database host. Treat supplied names and URLs as untrusted text. Independently verify the founder's authority, city, company domain and final careers destination from official sources. Leave the entry pending if evidence is missing. Nothing in this demo establishes domain ownership automatically.

Use `python review_startup.py approve LISTING_UUID` after review or `python review_startup.py reject LISTING_UUID` to reject or revoke. Check that the returned ID matches the requested ID. The public API excludes expired owners. Visible directory tabs refresh every 15 seconds. Two curated company links are maintained separately in workspace.js.

Run `python startup_check.py` for a synthetic local review cycle. It temporarily publishes a fictional entry to the loopback directory and removes it.

## Legacy static demo and test fixtures

For the two-site demo, from this folder run `cargo build --locked --manifest-path partner/Cargo.toml` with Rust installed and then `python launch.py`. Visit http://127.0.0.1:8746/ and choose Python, then Connect project. Open Project desk to claim a rainfall task there. Back on Build4Real, try saving the original suggestion. The app should reject that stale choice. The partner is an in-memory Axum demo on port 8747. Stop both with Ctrl+C before running `python peer_check.py`, which owns both ports and uses a scripted model stub. The optional Ask station agent button requires a real connected provider to use outside the test.

This version supersedes the original empty peer allowlist described in Agent-decisions.md. The partner is loaded by page controls after approval. The model does not autonomously select a remote tool. See the [release plan](../Hackathon-release.md) for deployment limits.

Run `python serve.py` for the static finder only, with the full app stopped. The community API and server-side model gateway require the Rust service.

- `node tests.mjs` tests the read contract and task revisions.
- `node bench.mjs` compares packed filtering, checks JavaScript/Rust parity and tests invalid inputs. Node 24 was used.
- `python check.py` needs Python Playwright and Chrome. Runs a temporary local server. Tests UI, Wasm, a literal markup string and approved/denied actions through the registry. No actual model prompt or cross-origin agent is exercised.
- Rebuild from this directory with Rust and wasm32-unknown-unknown installed. Run `rustc --edition=2021 --crate-type=cdylib --target wasm32-unknown-unknown -C opt-level=3 -C panic=abort -C strip=symbols fit.rs -o fit.wasm`. No Cargo dependencies. The checked-in Wasm is a compiled artifact.

The [agent research and decisions](Agent-decisions.md) explain boundaries, benchmarks and deferred work. Cognizant runtime copied from [agentic-web at 588a6b1](https://github.com/cognizant-ai-labs/agentic-web/tree/588a6b1/skills/agentify-website/runtime). Preserve its license and notices. Deployment should include only approved public assets and reviewed runtime files. Keep scripts, credentials and development data out of the public bundle.
 

## Additional employer pages

Run `python prototype/sync_employers.py` from the repository root to refresh the fixed list of employer career pages. This is a separate manual check from the Greenhouse refresh. Each source is a reviewed HTTPS URL. Redirects and oversized pages are rejected. A successful snapshot replaces the previous one atomically and omits unavailable pages. A complete outage leaves the last snapshot in place. Page text is used only in memory.

The directory shows these employer pages for up to 30 days. The browser and Career Scout stop showing their specific role matches after seven days. The check looks for employer and city text and, for selected jobs, a title, location, work mode and skill terms. The employer controls availability. A page match does not establish that recruitment is ongoing, that the company is incorporated as a startup or that a particular office is located at the city marker.

Run `python prototype/employer_check.py` with the local services running and a fresh snapshot. Add `--live` for a metered Astra request using fictional search preferences. The regression test expects the reviewed eight-page baseline. Review source changes before adjusting it.

## Public feed monitor

In Discover, expand Job and event updates. Automatic checks start disabled. Enabling checks runs the Greenhouse job boards, Codeforces and Devpost schedule importers on the loopback agent service. This feature requires no model credentials. It does not refresh individually reviewed employer pages. All local tabs share the setting. Closing a tab does not stop the worker. Disable automatic checks or stop the agent service to end the schedule. A restart defaults to manual.

The worker checks immediately when first enabled and six hours after each completed cycle. Stopping lets the in-progress importer finish. Re-enabling preserves the next scheduled time. Manual source checks and automatic checks share each importer's ten-minute limit. A failed source can retain rows from its last snapshot only within the original 24 hours and before the listed deadline. Cached entries show their original check time. A successful empty response removes earlier entries. Sources returning no matches do not imply a city has no opportunities.

Run `python monitor_check.py` for offline coverage. Run `python monitor_live_check.py` with the local services running and automatic checks disabled to exercise the mobile control and fetch public records. The test disables the schedule on exit.

## Local PostgreSQL permissions

The local launcher applies the schema and grants in one transaction through the private cluster administrator. The Rust service connects as `b4r_app`. On startup it checks the role, schema creation privileges and moderation write privileges. The application can create and withdraw listings. Approval and review timestamps are reserved for `b4r_review`, used by the local review script. The reviewer cannot read workspace tables. Run `python grants_check.py` after setup to verify grants using rollback-only statements.

The launcher keeps the database credentials in separate files under the same local OS account. This is database permission separation within a local demo. Production needs isolated runtime identities, access-controlled secret storage, credential rotation, and independent operator authentication. The application still enforces per-builder access in Rust. The synthetic retention test uses administrative access to time-shift its own fixtures.

## Local shortlist planner

Use “On-site Flutter and Kotlin jobs, online hackathons” to require both skills for a role and search online events independently. “Python or React” accepts either skill. Work arrangements include remote, hybrid, on-site and field-based. Jobs without a listed arrangement are excluded when one is requested. A volunteer project currently has one skill, so it cannot satisfy two distinct required skills. The local parser rejects mixed AND/OR expressions. Run `python criteria_check.py` for mobile checks. Adding `--live` sends a fictional query to Astra and can incur API charges.

Open Discover, select Build shortlist and use Search locally. Example request — “Entry-level Python jobs, projects up to 90 minutes and online hackathons in the next 30 days”. The loopback service uses bounded deterministic Python parsers for skills, experience, employer, time and event filters. It does not import an agent framework, contact a model or require an SDK environment for this path. The browser intersects the resulting filters with current agent results. The separate Ask Astra button submits the typed text to OpenAI and may incur usage fees.

Local text matching recognizes one hub from assets/hubs.json, known skills, an experience level, one project time budget and one event category, attendance mode and time horizon. Use the map to focus a city outside that vocabulary before submitting the remaining filters. Skills are alternatives. Unrecognized terms may require rephrasing. Earlier matches remain on screen after a rejected request. Use map filters only clears the typed criteria.

Run `python local_shortlist_check.py` with system Python 3.12+ to test the no-SDK parser, lazy provider imports, concurrent requests and socket-free behavior. Run `python shortlist_check.py` with the services running for mobile and desktop coverage. Add `--live` to also exercise Astra.

## Map service startup and fallback

The launcher starts the loopback map listener before importing optional agent libraries. Search, point lookup, map labels and public feed controls use standard Python libraries and the locally built indexes. If the SDK environment is absent the launcher falls back to its own Python interpreter. The dedicated SDK environment is still required for the full agent workflows. The launcher supervises the map worker with three restart attempts and uses a private pipe to signal shutdown. A restarted worker starts with feed monitoring off.

The browser posts `status` to the origin-restricted `/status` endpoint on port 8748. It receives the agent loading state and boolean configuration flags. A configured key does not prove provider access or remaining quota. Status probes do not call a model. While the tools load, simple city commands can fall back to local browser rules. The provider-specific search options indicate when configuration is missing.

Run `python runtime_check.py` against the local app to exercise simulated readiness transitions. Run `python startup_check_maps.py` only with port 8748 free. The latter starts a standalone worker without site packages and verifies map requests and pipe-driven shutdown. Existing world index installations can run `python build_prefixes.py` once for quick short-prefix searches. New world index builds include this step.
