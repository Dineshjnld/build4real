# A free Telegram pilot for Build4Real

## Recommendation

Start with one standard BotFather bot, one private chat per consenting user and the existing Rust account service. Leave paid broadcasts off. The optional managed path adds distinct bot identities while sharing one service and database. It does not require a new server per person. The current service also requires an encryption key in shared mode. See [setup](telegram-setup.md).

The incremental messaging budget is ₹0 at standard rates. This assumes modest opt-in usage, no paid broadcasts, no purchased models and sufficient capacity on existing hosting. The backend, database, domain and data transfer have separate costs. A free pilot cannot promise always-on service.

| Service | Fit and constraints |
|---|---|
| [Telegram Bot API](https://core.telegram.org/bots/faq#my-bot-is-hitting-limits-how-do-i-avoid-this) | Standard messages are free. Aim below one message per second per chat and around 30 per second across a bot. The single outbox worker waits 1.2 seconds between attempts across all chats. It prioritizes cost over throughput. Interactive replies are separate. Backoff is bounded and delivery can fail. |
| [Managed bots](https://core.telegram.org/bots/features#managed-bots) | Optional per-user bots. The server checks getMe.can_manage_bots during registration. Without permission the website offers a shared connection only. Management tokens never enter the frontend. |
| [Inline buttons](https://core.telegram.org/bots/api#inlinekeyboardbutton) | Used for session review and read receipts. Marking a notification read does not approve a referral. Use browser-owned approval for sharing personal data. |
| [Mini Apps](https://core.telegram.org/bots/webapps) | Optional browser extension. Future work would require server-side validation of Telegram initialization data and testing passkey support in embedded browsers. Existing HTTPS links avoid another authentication scheme. |
| [Telegram Serverless](https://core.telegram.org/bots/serverless) | JavaScript hosting and built-in storage may suit a separate bot. No guaranteed free allowance for this workload was verified. It would duplicate the current webhook consumer. Keep disabled. |
| [Bot-to-bot](https://core.telegram.org/api/bots/bot-to-bot) | Private bot conversations require both bots to enable the feature. No need to expose human messages to other bots. Build4Real handles negotiations and sends each owner a summary. |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) and [Workers](https://developers.cloudflare.com/workers/platform/limits/) | Static preview fits Pages if the 491 MB model is omitted. Each file must fit 25 MiB. Workers Free allows 100,000 requests/day. A Worker adapter would require a separate implementation and cannot run this Docker setup unchanged. |
| [Render Free](https://render.com/docs/free) | A free web service can sleep after 15 idle minutes. Incoming webhooks may experience cold starts. Free PostgreSQL expires after 30 days. The repository Blueprint specifies a paid starter service. Avoid automatic provisioning. |
| [Neon Free](https://neon.com/pricing) | 100 CU-hours per project per month. Continuous SQL polling at 0.25 CU for 30 days would consume about 180 CU-hours. Idle suspension is unlikely while the worker polls continuously. |
| [Supabase Free](https://supabase.com/pricing) | 500 MB database and inactivity pauses. Test role creation, SQL grants, connection limits and migration compatibility on a disposable project before switching. No migration was performed. |

Do not enable more than one update consumer for a token. Do not copy account credentials into Pages or chat. No Telegram account credentials were available for a live test. The operator must confirm the correct bot, webhook origin and privacy policy before enabling real delivery.
