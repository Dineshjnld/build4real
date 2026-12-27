# Build4Real Publisher-Funded Otari Demo Proxy

Cloudflare Worker proxy for Build4Real's publisher-funded demo inference via Mozilla Otari (`https://api.otari.ai/api/v1`). This is demo infrastructure, not a production spend-control boundary.

## Security & Privacy Controls

- **Server-only secret:** Uses `env.OTARI_SERVICE_KEY` (set via `wrangler secret put`). Never hardcoded or exposed to browsers.
- **Browser origin policy:** Permits browser requests from `https://build4real.onrender.com`, `https://build4real-app.onrender.com`, `https://build4real-seven.vercel.app`, and `http://localhost` / `http://127.0.0.1` for local development. This is a CORS policy, not authentication; non-browser callers can forge an `Origin` header.
- **Header hygiene:** Strips any inbound `Authorization` header and **never** sends `Otari-Trace-Content: keep`.
- **Model & token pinning:** Pins all requests to `alibaba/qwen3.8-flash`, caps `max_tokens` / `max_completion_tokens <= 1024`, rejects bodies `> 48 KB` and `n > 1`.
- **Globally consistent per-IP limiting:** Derives a stable HMAC-SHA256 identity (`b4r_<16hex>`) only from Cloudflare's `CF-Connecting-IP`, then sends every reservation to one SQLite-backed Durable Object for that identity. The object serializes concurrent reservations and enforces sliding-window limits (12/min, 60/hr) across Worker isolates. It never trusts caller-controlled `X-Forwarded-For`; when the Cloudflare header is absent, those requests share one `anonymous` object. The Worker fails closed with `503` if the binding is absent or unavailable. This is a per-IP abuse control, not a global quota or provider spend cap.
- **Zero CAPTCHA / Turnstile:** No bot challenges or friction gates.

Durable Objects on the Workers Free plan have daily request and storage limits; exceeding a free allowance can make further operations fail until reset. This proxy fails closed when the limiter call fails. Do not treat the per-IP limits as authentication or a monetary budget. Before enabling the publisher-funded key, configure provider-side spend controls and a global abuse limit at the edge. Keep private user data out of this public proxy unless the product explicitly authorizes sending it to the provider.

## Deployment

The shared publisher budget uses one additional reservation per admitted request in the same Durable Object namespace. The checked-in demo settings allow up to 500 calls, 256,000 requested output tokens and 4 MiB of incoming JSON per UTC day across all clients. Tune the numeric `DAILY_CALL_LIMIT`, `DAILY_OUTPUT_LIMIT` and `DAILY_INPUT_BYTES` values in wrangler.toml before deployment. Setting any value to zero disables forwarding. Missing or invalid configuration and unavailable storage return 503. Exhaustion returns 429.

Each reservation counts the full output allowance, even for short replies, stream disconnects and upstream errors. The shared record stores only the UTC day number and three counters. Input accounting includes all raw JSON bytes, including tool schemas and whitespace. Older records without byte counts reserve 48 KiB per previous call until midnight UTC. Actual model input tokens, prices and other provider clients remain outside this quota. Keep provider billing limits in place and verify the shared counter in staging before enabling traffic.

```bash
cd deploy/llm-proxy
npx wrangler secret put OTARI_SERVICE_KEY
# Optional dedicated HMAC salt (defaults to OTARI_SERVICE_KEY if omitted):
npx wrangler secret put OTARI_USER_SALT
npx wrangler deploy
```

## Endpoints

The upstream fetch follows the incoming request signal and a 60-second deadline. Before response headers arrive, the proxy maps cancellation to 499, a deadline to 504 and other transport failures to 502. Once streaming begins, an interruption ends the stream without changing the HTTP status. Reservations remain charged. Verify disconnect handling in staging before public use.

- `GET /healthz` — health check
- `GET /v1/models` — lists the pinned model (`alibaba/qwen3.8-flash`)
- `POST /v1/chat/completions` — OpenAI-compatible chat completions (streaming & non-streaming)
