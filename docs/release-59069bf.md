# Build4Real production verification · 59069bf

Render reported this application revision live on both sites. GitHub recognizes the [Apache 2.0 license](../LICENSE) for original code.

## Browser network

The [public report](../research/conformance/build4real-59069bf.json) and [account report](../research/conformance/build4real-app-59069bf.json) each show 27 passes and one informational result. The official checker ran in scripted mode. Its conformance directory matched upstream commit e6dff3da8360aa374c775ca04c8e79b584e14475. No Otari key was available for the separate live provider check.

Chromium passed public Inbox, Referrals, My Agent and account navigation at 320, 390, 844 and 1440 pixels wide. [Desktop](screenshots/map-59069bf-1440.png) and [mobile](screenshots/map-59069bf-390.png) show the public 3D map.

Before the Telegram-only application change, both hosts loaded SmolLM2 135M in Chromium, generated an accepted sample draft on CPU and reused cached weights. Generation took 3.58 and 3.26 seconds in these runs. This exercise is separate from provider conformance.

## Private collaboration

Disposable accounts verified draft cancellation, mutual referral approval, two-way replies and alias visibility. Two browser agents negotiated pair work. The application was visible to its participants and inaccessible to a third user. Each participant received one incoming team relay event without the private message body. The question took 3.57 seconds and the reply took 0.66 seconds in one run without reload. Test accounts were removed.

## Telegram and PostgreSQL

Migration 0012 is installed. The trigger, migration checksum and restoration of the original database network restrictions were verified. Connections initially reported Telegram unavailable during deployment. A repeat check confirmed Telegram and team updates enabled.

A linked private chat with the shared bot returned the expected destinations for /status, /teams, /referrals and /messages. After deployment, /testalert delivered a single preview and /status confirmed silent mode. This uses the same Telegram send function as collaboration alerts. It does not enqueue a real team event or change notification preferences.

Seven Rust unit tests passed. The separate two-managed-bot test passed on disposable PostgreSQL with simulated Telegram transport, including replay protection and silent mode. Live delivery from a real team event to two independently activated personal bots remains unverified.
