# Build4Real release 7bc0d44

Render reported the public and account deployments live on this revision.

- The [public site](../research/conformance/build4real-7bc0d44.json) and [account site](../research/conformance/build4real-app-7bc0d44.json) each passed 27 official Stage 1 checks with one informational result. Scripted mode skipped live provider inference.
- Chromium passed public Inbox, Referrals, My Agent and account handoff navigation at 320, 390, 844 and 1440 pixels wide.
- Disposable accounts tested draft cancellation, mutual approval, alias visibility and two-way private referral replies without reloading.
- Two browser agents negotiated pair work on a temporary Python project. Participants saw the application and a third account could not. After approval, messages took 1.66 and 1.93 seconds in one desktop/mobile test. These observations are not a latency guarantee. Test accounts were removed.
- Telegram verified the shared bot identity and expected manager webhook. No pending updates or delivery error were reported. The account interface reported Telegram enabled and the team relay unavailable. This check did not verify personal bot delivery.
- The first team test used Flutter and received HTTP 400 when saving the test profile. Using Python for both participants passed. This does not establish Flutter support.

For the video, follow the [recording plan](demo-script.md). Only demonstrate features you can reproduce. Keep private account data and credentials off screen.
