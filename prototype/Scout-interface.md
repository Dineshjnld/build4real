# Opportunity scout

The main question for a member is “What did my agent find, and what can I do next?” The Workspace keeps the search field, the selected step and the resulting opportunities together. It uses a fixed workflow so that changing a view cannot change permission boundaries.

## Interface research

| Reference | Pattern applied to Build4Real |
|---|---|
| [LangSmith Studio for LangGraph](https://docs.langchain.com/langsmith/studio) | Make it possible to inspect the execution graph and use a simpler query interface. The graph can be collapsed without losing search. |
| [OpenAI Agent Builder walkthrough](https://developers.openai.com/cookbook/examples/agentkit/agentkit_walkthrough) | Show the selected step beside its workflow. Role and referral results have separate actions. |
| [Langfuse agent graphs](https://langfuse.com/docs/observability/features/agent-graphs) and [trace interface](https://langfuse.com/changelog/2026-11-20-redesigned-trace-view) | Separate the structure of the workflow from the time spent in individual steps. Keep an inspector available at phone sizes. |
| [n8n execution history](https://docs.n8n.io/workflows/executions/single-workflow-executions/) | Let the member select a previous run without repeating the operation or publishing its results. |
| [LangSmith assistant configuration](https://docs.langchain.com/langsmith/configuration-cloud) and [n8n review for tool calls](https://docs.n8n.io/advanced-ai/human-in-the-loop-tools/) | Let the owner see which tools are available. Separate permission to prepare a draft from approval to disclose one answer to one recipient. |

These references informed the interface. The implementation uses local JavaScript, semantic HTML controls, SVG and CSS container queries. No provider account is needed to run it. The workspace does not send requests to these reference products.

## Interaction and data boundaries

- **Run scout** reloads the local listing snapshots and the current session, then recomputes freshness, ranking and referral eligibility. It never submits a request, sends a message, grants access, or refreshes the upstream publisher. Source checks and employer availability are separate.
- **Graph** shows sources on the left and result branches on the right. Selecting a step updates the inspector. Selecting the centre opens the detailed activity view. Dashed lines indicate an unavailable member or screening branch. Motion illustrates data flow and respects reduced motion.
- **Runs** shows the current computation and up to eight manual runs in this tab. Timings measure local functions only. They exclude network latency, rendering and time spent waiting for a human. The bars use the sum of measured step times. Skipped steps are marked off. The view stores counters, timestamps, durations and state flags in memory. It excludes identity fields, queries, private evidence and chat. A fresh session or preference revision resets it.
- **Approvals** are handled through the authenticated thread. The inspector suggests a next step and can navigate to a review or a map. The existing server-side checks still govern every disclosure.

## Access and private notes

The [Skills library](Skill-library.md) lets each member review a separate project, experience, matches and notes for each skill. Its charts count co-occurring skills in indexed listings. Selecting a suggested skill opens a blank form. Primary notes are edited in Access. Additional skills have their own pause, editing and removal controls.

Open **Workspace → Access** to change the scout’s tools. The profile setup consent covers all three local tools. Existing demo accounts retain their previous behavior until the owner changes it. The master pause overrides the stored choices. Changing a tool invalidates open previews and clears the timing history for that revision.

| Control | What changes | What stays available |
|---|---|---|
| Job matching | The browser stops computing profile-based job picks. | Public role search, the owner's own preferences and public map results. |
| Referral checks | The server stops new outgoing requests, filtered city matches and notifications for new offers. The browser skips eligibility checks. | The member's own offers, existing conversations and independently authorized drafts. |
| Private drafts | The server rejects topic lookups for drafting and new answer disclosures. | The signed-in owner can inspect or change their own notes and skip questions. |
| Withdraw answer | The selected thread stops returning the optional answer to either party. | Other threads, original project summary, approvals, chat and private memory. |
| Edit or delete an individual note | A database trigger withdraws previous disclosures of that topic as part of the same transaction. Restoring text cannot restore a grant. | Unrelated topics, approvals and chats. |

**Edit preferences** updates the primary profile in place. Changing a keyword keeps existing grants. Changing the skill, years or project withdraws the previous primary evidence from existing introductions and requires a new request to disclose the replacement. Changing an individual note withdraws only that answer. Approved conversations stay open. A withdrawal cannot erase a copy already read or saved by a recipient. A disconnected or editing browser can retain the previous view until it refreshes. A demo session gives its holder access to the owner's editor. Do not put real personal details in this local demo.

### Local API

All mutations use `POST /api/workspace` with the session cookie, the same-origin request header, `confirm: true` and the current memory revision. The account lock serializes writes. Only the owner can change these records. Invalid actions or extra fields on these operations return an error. Stale changes return a conflict.

| Operation | Additional inputs | Result |
|---|---|---|
| `set_tool` | `tool` set to `jobs`, `referrals` or `drafts` and a boolean `enabled` | New revision |
| `edit_note` | `topic` and `body` of up to 400 characters | New revision |
| `delete_note` | `topic` | New revision |
| `revoke_answer` | `id` of the owner's outgoing thread | Thread identifier |

`GET /api/referrals` includes the owner's tool flags and a list of saved topic names. It omits unshared note text. The owner editor reads one note via `GET /api/referrals/evidence?edit=testing`. The draft endpoint uses `?topic=testing` and checks both pause and draft access. The full profile editor can read all notes. This is a distinction within the trusted same-origin application. It does not isolate malicious scripts already running in the owner's browser.

## Scheduled checks

Members can opt in separately for job matches and referral matches under **Access**. These checks run on the local Rust server against the approved PostgreSQL catalog. The alert list and schedule history are separate from the browser graph and manual Runs view. Edits preserve schedules. Forgetting the profile removes schedules and their results. See [Scheduled checks](Scheduled-checks.md) for details and tests.

## Verification

`studio_check.py` uses two fictional profiles. Chrome, Firefox and WebKit passed the graph, keyboard focus, draft, rerun, account isolation, match explanation, map and paused-agent checks. In Chrome the test also fills the eight-run history, interrupts the next snapshot request and verifies that the previous history and the Run button survive. The test rejects any model request. `layout_matrix_check.py`, `interaction_layout_check.py` and `accessibility_check.py` provide complementary checks.

`access_check.py` exercises four synthetic accounts, stale and concurrent writes, selective disclosure withdrawal and retained conversations. `access_ui_check.py` accepts `chrome`, `webkit` or `firefox`. It exercises the actual controls at ten sizes and checks both sides of withdrawal. Chrome also runs four automated accessibility scans. The most recent WebKit run passed after earlier timeout and intermittent inbox refresh errors. Investigate those errors further before release.

View the [access panel](../research/access-light-1440.png), [phone controls](../research/access-dark-390.png), [earlier 27-second silent walkthrough](../research/workspace-tour.mp4), [laptop graph](../research/city-workspace-1366.png), [phone graph](../research/city-workspace-390.png), [laptop timing view](../research/scout-runs-1440.png) and [phone timing view](../research/scout-runs-390.png). Listing totals reflect local snapshots at capture time. The preview uses fictional profile information.
