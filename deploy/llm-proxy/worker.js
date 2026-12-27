// Hardened, Stage-1-safe Mozilla Otari publisher-funded demo proxy for Build4Real.
// No bot/Turnstile challenge; strict origin allowlist, model pinning, body & token caps,
// HMAC-SHA256 user IDs, and zero Otari-Trace-Content retention.

const OTARI_UPSTREAM = "https://api.otari.ai/api/v1";
const ALLOWED_MODELS = new Set(["alibaba/qwen3.8-flash"]);
const PINNED_MODEL = "alibaba/qwen3.8-flash";
const MAX_BODY_BYTES = 48 * 1024; // 48 KB
const MAX_TOKENS_CAP = 1024;
const RATE_LIMIT_MINUTE = 12;
const RATE_LIMIT_HOUR = 60;
const PROVIDER_TIMEOUT_MS = 60_000;

async function readLimitedBody(body) {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const buffer = new Uint8Array(MAX_BODY_BYTES);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, used);
      if (value.byteLength > buffer.length - used) {
        reader.cancel().catch(() => {});
        return null;
      }
      buffer.set(value, used);
      used += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

const STATIC_ORIGINS = new Set([
  "https://build4real.onrender.com",
  "https://build4real-app.onrender.com",
  "https://build4real-seven.vercel.app",
]);

const LOCAL_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return STATIC_ORIGINS.has(origin) || LOCAL_ORIGIN_RE.test(origin);
}

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function plainError(status, message, origin) {
  return new Response(message, {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

async function computeUserId(request, secret) {
  // Cloudflare supplies this value for inbound requests. Never fall back to
  // X-Forwarded-For: callers can choose that header and evade per-IP buckets.
  const ip = request.headers.get("CF-Connecting-IP") || "anonymous";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(ip));
  const hex = [...new Uint8Array(sig)]
    .slice(0, 8)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
  return `b4r_${hex}`;
}

// A single Durable Object owns each HMAC-derived IP bucket across Worker isolates.
export class RateLimitBucket {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/daily") {
      const { tokens, bytes } = (await request.json().catch(() => null)) ?? {};
      const callsLimit = this.env.DAILY_CALL_LIMIT;
      const tokensLimit = this.env.DAILY_OUTPUT_LIMIT;
      const bytesLimit = this.env.DAILY_INPUT_BYTES;
      if (![callsLimit, tokensLimit, bytesLimit].every(n => Number.isSafeInteger(n) && n >= 0) ||
          !Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_BODY_BYTES ||
          !Number.isSafeInteger(tokens) || tokens < 1 || tokens > MAX_TOKENS_CAP) {
        return new Response(null, { status: 503 });
      }
      // Reserve the maximum before forwarding. Streams and failed attempts
      // may never return usage, so reservations are never refunded.
      const status = await this.ctx.blockConcurrencyWhile(async () => {
        const day = Math.floor(Date.now() / 86_400_000);
        const last = await this.ctx.storage.get("daily");
        if (last !== undefined && (![last?.day, last?.calls, last?.tokens].every(
          n => Number.isSafeInteger(n) && n >= 0) || last.day > day)) return 503;
        const current = last?.day === day ? last : { day, calls: 0, tokens: 0 };
        // Existing daily records predate byte accounting. Bound prior usage
        // conservatively by the maximum request size until the UTC reset.
        const used = current.bytes === undefined ? current.calls * MAX_BODY_BYTES : current.bytes;
        if (!Number.isSafeInteger(used) || used < 0) return 503;
        if (current.calls >= callsLimit || current.tokens > tokensLimit - tokens ||
            used > bytesLimit - bytes) return 429;
        await this.ctx.storage.put("daily", {
          day, calls: current.calls + 1, tokens: current.tokens + tokens, bytes: used + bytes,
        });
        return 204;
      });
      return new Response(null, { status });
    }
    if (request.method !== "POST" || url.pathname !== "/reserve") {
      return new Response("Not found.", { status: 404 });
    }

    const allowed = await this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const events = (await this.ctx.storage.get("events") || [])
        .filter(stamp => Number.isSafeInteger(stamp) && stamp > now - 3_600_000);
      const minuteCount = events.filter(stamp => stamp > now - 60_000).length;
      if (events.length >= RATE_LIMIT_HOUR || minuteCount >= RATE_LIMIT_MINUTE) {
        await this.ctx.storage.put("events", events);
        return false;
      }
      events.push(now);
      await this.ctx.storage.put("events", events);
      return true;
    });

    return new Response(null, { status: allowed ? 204 : 429 });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin(origin)) {
        return plainError(
          403,
          "Origin not permitted for the Build4Real demo proxy. Connect with Otari or configure your own BYOK key.",
          origin
        );
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method === "GET" && url.pathname === "/healthz") {
      return Response.json({ ok: true, model: PINNED_MODEL }, { headers: corsHeaders(origin) });
    }

    if (!isAllowedOrigin(origin)) {
      return plainError(
        403,
        "Origin not permitted for the Build4Real demo proxy. Connect with Otari or configure your own BYOK key.",
        origin
      );
    }

    if (request.method === "GET" && url.pathname === "/v1/models") {
      return Response.json(
        {
          object: "list",
          data: [
            {
              id: PINNED_MODEL,
              object: "model",
              owned_by: "otari-publisher-demo",
            },
          ],
        },
        { headers: corsHeaders(origin) }
      );
    }

    if (request.method !== "POST" || url.pathname !== "/v1/chat/completions") {
      return plainError(404, "Endpoint not found.", origin);
    }

    const serviceKey = (env.OTARI_SERVICE_KEY || "").trim();
    if (!serviceKey) {
      return plainError(
        503,
        "Demo proxy key is not configured. Connect with Otari or use your own BYOK key.",
        origin
      );
    }

    // Reject oversized bodies before parsing.
    const declaredLen = Number(request.headers.get("Content-Length") || "0");
    if (declaredLen > MAX_BODY_BYTES) {
      return plainError(
        413,
        "Request body exceeds 48 KB demo limit. Connect with Otari or use your own BYOK key.",
        origin
      );
    }

    let rawBytes;
    try {
      rawBytes = await readLimitedBody(request.body);
    } catch {
      return plainError(400, "Could not read request body.", origin);
    }
    if (!rawBytes) {
      return plainError(
        413,
        "Request body exceeds 48 KB demo limit. Connect with Otari or use your own BYOK key.",
        origin
      );
    }

    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(rawBytes));
    } catch {
      return plainError(400, "Invalid JSON request body.", origin);
    }

    if (!body || typeof body !== "object" || !Array.isArray(body.messages) || body.messages.length === 0) {
      return plainError(400, "Missing required messages array.", origin);
    }

    if (body.n !== undefined && body.n !== 1) {
      return plainError(400, "Demo proxy only permits n=1.", origin);
    }

    if (body.model !== undefined && !ALLOWED_MODELS.has(body.model)) {
      return plainError(
        403,
        `Demo proxy is pinned to ${PINNED_MODEL}. Connect with Otari or use your own BYOK key for other models.`,
        origin
      );
    }

    const salt = (env.OTARI_USER_SALT || serviceKey).trim();
    const userId = await computeUserId(request, salt);
    if (!env.RATE_LIMITER) {
      return plainError(503, "Demo rate control is unavailable. Try again later.", origin);
    }

    let rateResponse;
    try {
      const id = env.RATE_LIMITER.idFromName(userId);
      rateResponse = await env.RATE_LIMITER.get(id).fetch("https://rate-limit/reserve", {
        method: "POST",
      });
    } catch {
      return plainError(503, "Demo rate control is unavailable. Try again later.", origin);
    }
    if (rateResponse.status === 429) {
      return plainError(
        429,
        "Demo rate limit reached. Connect with Otari or use your own BYOK key to continue.",
        origin
      );
    }
    if (rateResponse.status !== 204) {
      return plainError(503, "Demo rate control is unavailable. Try again later.", origin);
    }

    const requestedMax = Number(body.max_completion_tokens ?? body.max_tokens ?? MAX_TOKENS_CAP);
    const cappedMax = Number.isFinite(requestedMax) && requestedMax >= 1
      ? Math.min(Math.floor(requestedMax), MAX_TOKENS_CAP)
      : MAX_TOKENS_CAP;

    try {
      const budgetId = env.RATE_LIMITER.idFromName("publisher-daily");
      const reservation = await env.RATE_LIMITER.get(budgetId).fetch("https://rate-limit/daily", {
        method: "POST", body: JSON.stringify({ tokens: cappedMax, bytes: rawBytes.byteLength }),
      });
      if (reservation.status === 429) {
        return plainError(429, "Shared demo budget reached. Try again after midnight UTC.", origin);
      }
      if (reservation.status !== 204) return plainError(503, "Demo budget unavailable.", origin);
    } catch {
      return plainError(503, "Demo budget unavailable.", origin);
    }

    const upstreamPayload = {
      model: PINNED_MODEL,
      messages: body.messages,
      stream: Boolean(body.stream),
      max_tokens: cappedMax,
      max_completion_tokens: cappedMax,
      user: userId,
    };

    if (typeof body.temperature === "number" && body.temperature >= 0 && body.temperature <= 2) {
      upstreamPayload.temperature = body.temperature;
    }
    if (Array.isArray(body.tools)) {
      upstreamPayload.tools = body.tools;
    }
    if (body.tool_choice !== undefined) {
      upstreamPayload.tool_choice = body.tool_choice;
    }
    if (body.stream && body.stream_options && typeof body.stream_options === "object") {
      upstreamPayload.stream_options = body.stream_options;
    }

    // Inbound Authorization is deliberately stripped; only server-side OTARI_SERVICE_KEY is sent.
    // Otari-Trace-Content is NEVER sent.
    const deadline = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
    const signal = AbortSignal.any([request.signal, deadline]);
    let upstreamRes;
    try {
      signal.throwIfAborted();
      upstreamRes = await fetch(`${OTARI_UPSTREAM}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${serviceKey}`,
        },
        body: JSON.stringify(upstreamPayload),
        signal,
      });
    } catch {
      if (request.signal.aborted) return plainError(499, "Request stopped.", origin);
      if (deadline.aborted) return plainError(504, "Model response timed out.", origin);
      return plainError(502, "Model service unavailable.", origin);
    }

    if (upstreamRes.status === 429) {
      upstreamRes.body?.cancel().catch(() => {});
      return plainError(
        429,
        "Publisher demo quota reached. Connect with Otari or use your own BYOK key to continue.",
        origin
      );
    }

    const resHeaders = {
      ...corsHeaders(origin),
      "Content-Type": upstreamRes.headers.get("Content-Type") || "application/json",
    };

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: resHeaders,
    });
  },
};
