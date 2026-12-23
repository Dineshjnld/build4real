# Guides, search and scheduled checks

## Try it locally

1. Open **More → [Workspace](http://127.0.0.1:8746/#workspace)**. Use the arrow keys to move between destinations, Enter to follow a link, and Escape to close More. On smaller screens, the button beside the logo or Ctrl/Command + Backslash toggles the bottom navigation bar. That preference persists in this browser.
2. Click a city bar in **Market overview** to examine that city on the map. In **Map** use **Layers** to manage street detail. Open **Opportunities** and select a date to filter by deadline or contest start. Select it again to clear the date.
3. Choose the floating guide, or **Ask AI → Guides**. Drag it, dock it left or right, or hide it in movement settings. The guide follows the page by default. You can choose a different specialty and keep the same draft.
4. Choose a suggestion, edit the draft, then choose **Review in Ask AI**. An existing draft requires confirmation before a swap. Inspect the destination before submitting. A watch opens a local preview. A recurring check requires confirmation in [Scheduled checks](Scheduled-checks.md).
5. In Workspace, try **JS roles** or **Python roles**. If there are openings for connected skills, the results include up to three related searches. Select one to start a separate query. Hover for the relationship. A query that also specifies a city keeps its conditions and skips these suggestions.

## What the guides can do

| Page | Guide | Available next step |
|---|---|---|
| Discover | Map scout | Compare indexed cities or preview a watch |
| Opportunities | Event finder | Draft a search by event type or time |
| Projects | Project partner | Look for open projects or short tasks |
| Startups | Career scout | Check indexed employers or job picks |
| Builders | Team finder | Open the team finder or draft a project search |
| Workspace | Referral guide | Preview job picks or review referrals |

These are browser-side roles in one assistant. They use local rules and existing tools. Opening the guide does not call a model. The context consists of public counts, up to two suggested city names, the current city when recognized, event count, time preference, and in Workspace a profile-present flag and active schedule count. A handoff transfers editable text to Ask AI. Explicit submission there follows the displayed destination. Private matching and disclosure use separate controls. The guide never authorizes an introduction or starts an application.

**Voice** reveals the controls and privacy note. **Start listening** requests browser dictation for one utterance. A browser speech service may process audio remotely. Use public information only. Review or delete the transcript before handing it over. **Read guide** uses a local English voice when available and reads the guide summary. Closing the guide stops speech. If the browser lacks support, type the request. Automated checks use speech doubles. Device permissions and real transcription quality need testing on physical hardware.

## Search and communication costs

The browser builds a token index on demand for a single public catalog snapshot. Searches start from the rarest term and intersect matching sets in catalog order. Workspace search, map previews and guides reuse that snapshot on their next read. A replaced feed, changed vocabulary, clock rollback, future check time, deadline or age limit invalidates it. A view already open can still require refresh. The snapshot excludes private profiles, permissions, applicant evidence and match scores.

[Skill aliases](assets/skill-terms.json) describe equivalent public search terms. [Skill relationships](assets/referral-agents.js) distinguish a framework using a language from two names for the same skill. Those relationships only suggest a new search. They cannot expand qualifications or authorize disclosure. The editorial graph is intentionally small and covers selected technologies.

In the [Node fixture](../research/guide-lookup.json), 60 city lookups over 12,000 fictional roles took 2,845 ms using repeated scans. The index took 150 ms to build and the lookups took 8.3 ms together. The serialized public count summary in this fixture occupied 90 bytes. That is a sample size for one component, independent of draft length, model tokens or total network traffic.

## PostgreSQL measurements

The worker separates named and unrestricted schedules, looks up city and expiry through an expression index and groups inventory totals before joining new matches. The database still checks permissions and freshness. The browser never gets access to the raw scheduler pool.

[Recorded medians](../research/scout-city-performance.json) in milliseconds on a warm local PostgreSQL instance. The fixture has 50,000 fictional jobs, 200 cities and every seventh job expired. Each query has one warmup and five measured runs with alternating order. The test checks selected IDs and inventory summaries against the prior queries.

| Scope | Previous ID lookup | Current ID lookup | Previous inventory | Current inventory |
|---|---:|---:|---:|---:|
| One city | 62.951 | 0.889 | 77.344 | 1.438 |
| Three cities | 28.065 | 1.132 | 27.383 | 1.188 |
| Five cities | 77.593 | 3.573 | 83.654 | 4.000 |
| No matches | 80.176 | 0.204 | 74.667 | 0.671 |
| All cities | 17.200 | 22.742 | 46.710 | 24.315 |

The all-city ID query was slower by 5.542 ms. Global inventory got faster. These are isolated query times, so adding them would not establish worker latency. Production throughput, write overhead, concurrent schedules, cold starts and the all-city query need separate measurement.

## Global skill selection

The city table above predates the skill index. For unrestricted schedules PostgreSQL now uses a GIN array index to find openings sharing at least one enabled skill. The existing per-skill experience check still decides eligibility. Inventory totals continue to include all current roles.

The [skill benchmark](../research/scout-skill-performance.json) compares the previous two-branch job pool with the revised pool, including the experience filter. The test uses temporary tables with 50,000 synthetic jobs and clears the GIN pending list after loading. The rare skill appears on 2% of listings. Its median dropped from 137.159 to 4.795 ms. Overlapping skills dropped from 129.644 to 20.089 ms. The common skill appears on 90% of listings and regressed from 123.724 to 135.036 ms. The disabled-only fixture returned no results. Each case checks both directions for missing and duplicate IDs. The test isolates query cost with one simulated schedule. Mixed concurrent loads and index maintenance during feed imports still need measurement.

## Reproduce from the project root

Use the local setup in [README](README.md) and fictional accounts. The SQL test creates temporary objects and rolls back. Benchmark commands replace the local measurement files. Use `--freshness` for just the new Node correctness checks.

```powershell
node prototype/workspace_agent_check.mjs
node prototype/agent_lookup_check.mjs --freshness
node prototype/agent_lookup_check.mjs
python prototype/scout_performance_check.py
python prototype/scout_performance_check.py --skills
python prototype/scout_schedule_db_check.py
python prototype/multi_city_check.py
python prototype/shell_check.py
python prototype/shell_check.py firefox
python prototype/shell_check.py webkit
python prototype/guide_check.py
python prototype/guide_map_check.py
python prototype/quick_find_check.py
python prototype/events_check.py
python prototype/layout_matrix_check.py --tag navigation
```
