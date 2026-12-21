# Workspace commands

Open [Workspace](http://127.0.0.1:8746/#workspace) and press **Ctrl + K** or **⌘ K**. Use the shortcut key next to the search field on a laptop or its list icon on a narrow screen. This opens the same local command finder. Type to filter, use the arrow keys to move and Enter to open. Escape cancels. Tapping a result also opens it.

| Try | What happens |
|---|---|
| A city name | See indexed roles and the three employers with the most listings in the desktop preview. Open the existing map filtered to that city. |
| Compare Kakinada and Nellore | Compare city totals with job picks and referral matches. Select up to five cities in the current index. |
| Watch jobs in Kakinada and Nellore | Open a schedule preview. Review the scope, choose the interval and confirm to save. “Monitor referrals in Kakinada” targets the separate referral schedule. |
| A skill such as Python | Choose the suggested search to see matching roles. Counts in the finder use current indexed roles only. Any sample referrals in the main results are separate. |
| Watch jobs | If personal ranking is enabled, review the selected city on the map and choose whether to schedule a watch. Opening this preview does not schedule anything. |
| Runs | View the current browser check and available tab-local scout summaries. |
| Permissions | Review agent tools and schedules. |
| Approvals | Open the private review queue for a signed-in profile. No answer or decision is sent. |

In **Ask AI**, use the same comparison and watch commands, or try **Map my job picks**. Read the routing preview before sending. Recognized private commands stay on the local workspace path, including when validation fails. Choose **Back to Ask AI** or press Escape to recover your draft. Saving a schedule opens Access. Changing its city coverage clears earlier checks and alerts for that schedule.

The command list is built from the current browser snapshot and existing authorization flags. Suggestions change with the active index and settings. The preview uses employer counts from that snapshot. No model request, external navigation, persistent query history or write endpoint is part of filtering. Selecting an entry reuses the existing read-only search or switches an existing panel. When a listing changes, refresh the scout before acting on it. Missing or ambiguous city routes are skipped.

## Saved views

The **Start in** control appears only when signed in. It lets someone who both seeks and offers referrals change which appears first. Choosing a layout does not change their role, profile visibility, evidence, permissions or schedules. The default view prioritizes the matching panel or active inbox. Projects and Startup bring existing panels above the scout. A jump from a map result takes precedence for that visit.

The private `profile` object from `GET /api/workspace` includes `workspaceView` and `workspaceRevision`. Saving uses `POST /api/workspace` with the four fields `op` set to `workspace_view`, `view`, `revision` and `confirm` set to true. The server accepts only overview, jobs, offers, inbox, projects and startup. It checks ownership from the current cookie, updates the profile row only if the version matches and returns 409 for a stale choice. Refresh after a conflict to see the newer choice. Deleting the profile removes the setting. The public Builders projection excludes both fields.

## Platform comparisons

[LangGraph](https://www.langchain.com/langgraph) highlights agent control. [LangSmith](https://www.langchain.com/langsmith/observability) emphasizes tracing. [Lindy](https://www.lindy.ai/) and [Sim](https://www.sim.ai/) were additional product references. For Build4Real we kept the source graph, run metrics, tool permissions and owner approval queue independently reachable. The finder shows the scope of a command before navigation and the account shield manages sign-in separately. No dashboards or hosted agent services from these products are embedded here.

## Test evidence

With the local services running, run the following from the project root.

```powershell
python prototype/quick_find_check.py
python prototype/quick_find_check.py --engine firefox
python prototype/quick_find_check.py --engine webkit
python prototype/opening_view_check.py
python prototype/opening_view_check.py --engine firefox
python prototype/opening_view_check.py --engine webkit
python prototype/dashboard_check.py
```

The command tests use fictional profiles and cover keyboard navigation, seven sizes, city filtering, a map handoff, skills, run history, dismissal, no-match behavior and no API writes during command use. Chrome also runs axe-core at 390 and 1366 pixels. The [desktop city preview](../research/commands-city-1366.png), [mobile command list](../research/commands-mobile.png) and [mobile filtered view](../research/commands-city-390.png) show the tested flows.

The opening view tests exercise all six choices through reloads, compare the agent's memory before and after each change, check that settings stay out of Builders and simulate a conflicting save. See the [desktop picker](../research/view-picker-1366.png) and [mobile picker](../research/view-picker-390.png). The dashboard test checks a map-to-referral jump with a different opening view saved. The tests use viewport emulation. Physical touch, hardware keyboard and screen-reader testing remain open.
