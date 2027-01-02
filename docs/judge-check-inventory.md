# Build4Real judge check inventory

Use the public demo for sample activity and the account site for private collaboration. The private checks create disposable accounts and delete them after the run. Tests that use scripted model output or simulated Telegram delivery record those limits below.

| Surface | Who can use it | Expected outcome | Repeatable check |
| --- | --- | --- | --- |
| Main navigation, Inbox views and Agent tabs | Visitor | Open each view using its link at phone and desktop widths. Public Inbox and profile links point to the account site. | [Product navigation](../tools/check-product-navigation.py) |
| Opportunity Map and City Directory | Visitor | Search Hyderabad, inspect the office, area or city placement, and follow the employer and geographic sources | [Map layout and office search](../tools/check-map-layout.py) |
| Map camera and agent labels | Visitor | Rotate, pan and zoom without obscuring the sampled agent labels. A city-level job shows worksite uncertainty. | [Label and motion sampling](../tools/check-map-labels.py), [Map layout](../tools/check-map-layout.py) |
| Map without WebGL | Visitor | Open the same office from a deep link, browse the source evidence and reach the listings with a keyboard | [Map layout and fallback](../tools/check-map-layout.py) |
| Jobs and events | Visitor | Inspect current listings, sources and evidence needed for a skills match | [Job cards](../tools/check-job-cards.py), [Match evidence](../tools/check-match-evidence.mjs) |
| My Agent and local planning | Visitor or signed-in user | Change agent preferences, review proposals before sharing and recognize an empty result | [Personal agent](../tools/check-personal-agent.py), [Agent plan](../tools/check-agent-plan.py) |
| Browser AI on the map | Visitor | Opening the map leaves model weights untouched. Opening Browser AI starts SmolLM2 and shows progress, cancellation and retry. | [Model request and cancellation with simulated weights](../tools/check-browser-ai-download.py) |
| Ask AI and public runtime | Visitor with a configured provider | The review dialog protects the draft. Approved requests can invoke the published website tools. | [Delayed provider review](../tools/check-chat-review.py), [Four tool flows with scripted responses](../tools/check-browser-network.py) |
| Partner agent | Visitor who approves the connection | The browser opens the approved peer and reads its listings without forwarding credentials or private input | [Live peer and scripted model choices](../tools/check-deadline-peer.py) |
| My Profile | Signed-in user | Download current profile and matching settings. Signing out removes the export control. | [Profile export with two isolated accounts](../tools/check-profile-export.py) |
| Referrals and Inbox | Eligible participants | Screen and approve a referral, cancel a draft, and exchange authorized private replies. One party cannot reveal the other party's identity by approving alone. | [Referral conversation](../tools/check-referral-agents.py), [Inbox sync](../tools/check-inbox-sync.py) |
| Team projects and Inbox | Project owner and applicant | Negotiate, accept and exchange approved messages. A third viewer cannot read the application. | [Team exchange, deep links and cleanup](../tools/check-team-exchange.py) |
| Telegram Connections and private commands | Linked account | Link or upgrade a bot, open an authorized conversation, mute, and disconnect. A block removes the thread and invalidates old read receipts. | [Telegram integration with simulated delivery](../prototype/server/src/telegram_tests.rs) via `python prototype/db_integration_test.py --telegram` |
| Published network | Visitor or peer website | Read the manifest, follow its network link and run standards checks on both deployment URLs | [Official checker setup](../research/conformance/README.md) |

The outstanding release checks include live Otari calls, two independently activated personal Telegram bots, and a continuous map-to-Telegram demonstration. Production migration `0012` is installed. Run the team exchange check with `--require-team-relay` to verify recipient-only events. The inventory covers the core judge journeys. Full control-by-control, device and failure-state coverage remains open. [Release evidence](release-59069bf.md)
