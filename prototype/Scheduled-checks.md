# Scheduled checks

Create a fictional demo profile, set up the personal agent and open **Workspace → Access**. Choose a schedule for jobs, referrals or both. Each can cover one to five indexed cities or all indexed cities. The choices are hourly, every six hours and daily. Each interval starts at save time. The first scan is due immediately. The UI displays dates in the browser's time zone.

Schedules are optional. Keep the local service and PostgreSQL running. Closing the browser stops its interactive agent graph. The local server can continue to check the existing index. It uses deterministic matching and does not fetch new employer pages, call a model, draft messages, contact members, send mail or apply. The separate public feed monitor controls source refreshes.

## Start on the opportunity map

In Workspace, try **Compare Kakinada and Nellore**, **Watch jobs in Kakinada, Nellore and Hyderabad** or **Monitor referrals in London and Toronto**. Availability depends on the current index. You can also open **Map → Compare cities** or select the comparison command in the command finder.

The comparison uses the complete job index for each selected city, including listings outside a temporary search. It shows employer and job counts. With matching enabled it also shows your personal picks and available matches from the referral tool. Choose a city, pin or personal count for its list. **Back to comparison** restores the group. **Back to filters** restores the original mode, country, selected city and scroll position in the list. An unknown location in a typed multi-city request stops the whole request. Counts indicate the contents of the local snapshot, not a city's overall hiring market.

Use **Add city** to include another place. Choose the × next to a city to remove it. The map can compare up to five at once. For all cities, use **Access → Scheduled checks** and select **All cities**. To change the membership of an existing watch, open **Edit** and use **Add another city** or the removal controls. Changing cities or frequency resets confirmation. Reordering the same cities does not clear previous results.

1. In Workspace, select **Map** and choose a city or a pin. You can also type “Watch jobs in Kakinada” or “Monitor referrals in Nellore”. The browser checks the city name against indexed roles. Choosing a city or typing a request does not create a schedule.
2. Choose **Jobs** or **Referrals**. The panel shows any existing schedule for that tool, including the interval and selected cities. Each tool can have one schedule. Choosing a different set of cities replaces only that tool's previous coverage after confirmation.
3. Select **Review schedule** or **Review change**. The confirmation locks the chosen group. The worker uses the saved profile across that group, independently of temporary search terms. Replacing the group clears that schedule's previous alerts and history. The editor explains this before saving. A change to the interval resets the confirmation checkbox.
4. Cancel with Escape to keep the current map and filters. Saving returns to **Access**. Check the run history, pause the check or open the results when they arrive.

The interface draws on [LangSmith scheduled runs](https://docs.langchain.com/langsmith/cron-jobs) and [ChatGPT task management](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt). Build4Real uses its own local worker. The browser sends no search or schedule data to these services.

## How matches arrive

1. The server checks only the approved cities or the explicitly selected worldwide scope in the time-limited employer index. The index excludes cached listings, sample roles, records without skill data and failed source checks. The comparison can show more listings than the worker checks. A source check does not guarantee a vacancy.
2. Jobs require at least one enabled skill with compatible years of experience. A role matching several skills produces one job alert. Unknown requirements still need confirmation. The saved keyword gives matches priority within a check. Referrals also require the keyword, a current indexed offer, a compatible provider minimum and an eligible member. Each offer uses only its own skill's experience. The check excludes one's own offers, blocked or restricted accounts and existing requests. Employer affiliation remains unverified.
3. Open **View alerts** or search for “show my alerts”. The first 60 unread matches are ordered by discovery time, keyword match and title. The browser groups alerts that share the full employer, role, city and source URL. A listing and a matching referral can therefore share one card. Providers retain independent criteria and review actions. Opening a referral uses the ordinary disclosure preview and approval flow. Mark one opening or the displayed batch as read. Only the displayed IDs are affected.
4. Run summaries show counts, a source timestamp and database processing time. The history holds the last eight checks per schedule. For multi-city watches, expand the latest check to see matches and new alerts by location, including cities that no longer have eligible listings.

## Owner controls

| Action | Effect |
|---|---|
| Pause one schedule | Hides its alerts and stops checks for that tool. Resume queues one new check. |
| Pause matching or disable a tool | Suspends the affected schedules and hides their alerts. Re-enabling restores the previous schedule unless it is separately paused. |
| Change the interval | Runs a fresh check and keeps history and receipts for the same city. |
| Change the city | Discards that schedule’s previous history and receipts. A rejected edit rolls back the entire change. |
| Remove a schedule | Deletes its history and all match receipts. Other schedules and manual tools stay available. |
| Change additional skills | Queues a recheck of existing unpaused schedules. The new skill filters also apply when reading alerts. |
| Edit preferences | Preserves schedules and read receipts. Queues a new check for unpaused schedules, retaining history. |
| Forget preferences or reset with the legacy API | Cancels both schedules and clears their records along with outgoing requests. |
| Account expiry | The service excludes expired accounts before cleanup. Deleting the account cascades through the stored preferences and schedules. |

## Execution and storage

```mermaid
flowchart LR
  User[Workspace Access] -->|Confirmed change| API[Local Rust API]
  API --> DB[(PostgreSQL schedules)]
  Feed[Approved publisher imports] --> Catalog[(Current roles)]
  DB -->|Due and enabled| Worker[Local Rust worker]
  Catalog --> Match[Policy and criteria checks]
  Offers[Eligible offers] --> Match
  Worker --> Match
  Match -->|Atomic commit| Results[(Receipts and summaries)]
  Results -->|Account notification| Inbox[Workspace alerts]
  Inbox --> Review[Human review]
```

The worker in `server/src/scouts.rs` polls every four seconds when idle. A transaction locks a due owner using `SKIP LOCKED`. The next statement rechecks permissions, reconciles matches and advances the due time in a single commit. One catch-up scan covers all missed intervals. A database error rolls back and triggers a retry after 15 seconds. The worker uses the application role. Reviewer and feed roles have no access to schedules and alerts.

The receipts store a tool, owner, opaque receipt ID, listing key or offer identifier, discovery time and read state. They contain no project answers, chat text or model keys. The read path rechecks current eligibility and source availability. A read receipt survives a source outage to prevent another alert on reimport of the same key. Changing city, removing the schedule or deleting the profile clears it. The status stream sends invalidations. The authenticated browser reads an updated snapshot. A disconnected browser or open editor may delay the visible update.

## Local API

Send changes to `POST /api/workspace` with the owner session, same-origin request, current preference `revision` and `confirm: true`. Owner identity is derived from the session. Configuration changes return a new preference revision. Old revisions are rejected. Read-only snapshots at `GET /api/referrals` include the signed-in member's `schedules` and `alerts`.

| Operation | Required fields in addition to revision and confirmation |
|---|---|
| `save_schedule` | `tool` of `jobs` or `referrals`, integer `hours` of 1, 6 or 24, and exactly one of `city` (single indexed name or the empty string for all) or `cities` (one to five distinct indexed names) |
| `pause_schedule` | `tool` and boolean `paused` |
| `remove_schedule` | `tool` |
| `read_alerts` | `ids` containing 1 to 60 unique currently visible unread receipt IDs |

## Reproducible checks

The API rejects mixed fields, duplicate cities, empty arrays, blank members, unindexed names and stale revisions. A failed edit leaves the previous schedule and receipts intact. The `cities` array in each response is the canonical saved set. An empty response array means worldwide coverage. The original `city` response is a display string. PostgreSQL stores the first member in the existing column, with up to four additional names in `other_cities`. Existing schedules keep their old scope on upgrade. The candidate view and due worker both use the same effective list. The `cities` field inside a new run summary contains one record per explicitly selected city with `indexed`, `matched` and `added` counts. Worldwide runs and pre-upgrade runs have no per-city detail.

Run these separately from the project root. Use a private local database and the existing Flutter career listings in Kakinada and Nellore. Tests use fictional profiles. The browser tests do not follow external employer links.

```powershell
python prototype/scout_schedule_db_check.py
python prototype/scout_schedule_check.py
python prototype/scout_schedule_ui_check.py
python prototype/scout_schedule_ui_check.py firefox
python prototype/scout_schedule_ui_check.py webkit
python prototype/city_watch_ui_check.py
python prototype/city_watch_ui_check.py firefox
python prototype/city_watch_ui_check.py webkit
python prototype/multi_city_check.py
python prototype/multi_city_ui_check.py
python prototype/multi_city_ui_check.py firefox
python prototype/multi_city_ui_check.py webkit
```

The SQL check runs the worker statement with disposable fixtures inside a rolled-back transaction. The integration test advances only its synthetic schedule deadline. The optional `python prototype/scout_restart_check.py` waits for a planned local service restart after printing READY. It watches the port, advances its own deadline while the server is down and confirms that exactly one catch-up preserves the recorded read state. It does not stop services.

The scheduling tests accelerate due times. They do not demonstrate sustained daily operation, physical mobile device behavior or throughput at production scale. The demo accounts still expire after seven days.
