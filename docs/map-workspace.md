# Opportunity workspace

Open the root or `#world` for the city view, `#discover` for the overview and `#home` for listings. Both builds use the same routes. Start the full app with `python run_local.py` from prototype after rebuilding the Rust server to apply migrations through 0009. Existing hosted databases require the operator migration procedure in database.md.

City view starts in Bengaluru. With street detail enabled the browser requests OpenFreeMap tiles. The map uses their building extrusions, street geometry and point labels. Three animated SVG agents follow the screen projection of a street segment. Motion illustrates exploration and does not track people or certify pedestrian access. Pan or zoom to choose another visible stretch. The city selector sets the catalog scope independently of panning. Meet & scout uses two local workers linked by MessageChannel. Job scout passes aggregate job and employer counts to Event guide, which adds city events and returns a snapshot summary to the navigator. No personal profile or model key is needed. Run `python prototype/city_browser_check.py` with a local server and network access for street tiles.

## Data and permissions

Refresh matches uses the existing directory, roles, projects and event loaders. The latest twelve refreshes live in the page. Counts exclude sample roles and omit projects. Loaders may fall back to partial snapshots, so zero means no indexed matches in the current scope. A flight visits at most four visible matching markers or clusters. Its path summarizes results and does not represent travel, external contact or exact workplaces. Without WebGL or animation, use the text summary and agent result buttons.

The listing comparison uses exact case-insensitive comma-separated tags and numeric experience bounds. Missing skills remain unconfirmed. Inputs are independent of private profile notes. Event invitations are editable local drafts. Posting an opening requires separate review. Event registration and membership remain external.

The tracker defaults to memory. Signed-in users choose Merge saved plan to bring profile entries into the tab, keeping local entries on key collisions. Save to profile confirms a replacement snapshot including notes and dates. To delete saved data, remove the entries and save again. Task matcher items remain local. The API uses POST /api/workspace with load_plan and save_plan operations, a session-derived owner, origin and session checks, a random revision and a 100-entry limit within the existing 48 KiB request limit. A stale revision returns 409. The profile deletion cascade removes the saved plan.

The referral guide checks personalized results only when both jobs and referrals are enabled. It matches the exact role, city, company and source URL. A mutual thread's received note count drives a notification after authenticated SSE reconciliation. Neither message bodies nor identities go to the floor renderer. Test with python prototype/db_integration_test.py --http using Cargo and PostgreSQL tools on PATH.

## Integration work

1. Expose per-source failures and timestamps from each loader. Validate provider permissions before adding new feeds.
2. Add per-entry conflict resolution for plans edited on multiple devices.
3. Extend event records with source-backed eligibility and team rules. Before publishing community submissions, add organization verification, moderation and abuse reporting. Migration 0009 supports private groups by reusable invite code and explicit join. Group limits are chosen by the lead and do not establish eligibility. Team discussion polling pauses while the event team editor is open.
4. Keep private referrals behind the existing full app session and consent gates. Validate two-party updates against a disposable database before connecting any external messaging provider.
