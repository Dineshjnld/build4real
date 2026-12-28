import assert from "node:assert/strict";
import { test } from "node:test";
import worker, { RateLimitBucket } from "./worker.js";

const origin = "https://build4real.onrender.com";
const endpoint = "https://proxy.example.test/v1/chat/completions";
const body = JSON.stringify({
  model: "alibaba/qwen3.8-flash",
  messages: [{ role: "user", content: "Synthetic test request" }],
});

function request(ip, payload = body) {
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": ip,
    },
    body: payload,
  });
}

function makeRateLimitNamespace(limits = { DAILY_CALL_LIMIT: 500, DAILY_OUTPUT_LIMIT: 256000, DAILY_INPUT_BYTES: 4194304 }) {
  const objects = new Map();
  return {
    idFromName(name) {
      return name;
    },
    get(id) {
      if (!objects.has(id)) {
        const values = new Map();
        let queue = Promise.resolve();
        const ctx = {
          storage: {
            async get(key) { return values.get(key); },
            async put(key, value) { values.set(key, structuredClone(value)); },
          },
          blockConcurrencyWhile(callback) {
            const prior = queue;
            let release;
            queue = new Promise(resolve => { release = resolve; });
            return prior.then(callback).finally(release);
          },
        };
        objects.set(id, new RateLimitBucket(ctx, limits));
      }
      const object = objects.get(id);
      return {
        fetch(input, init) {
          const request = input instanceof Request ? input : new Request(input, init);
          return object.fetch(request);
        },
      };
    },
  };
}

function proxyEnv(key = "synthetic-test-key") {
  return { OTARI_SERVICE_KEY: key, RATE_LIMITER: makeRateLimitNamespace() };
}

test("provider fetch follows caller cancellation and the proxy deadline", {timeout:10000}, async t => {
  const caller = new AbortController();
  const deadline = new AbortController();
  t.mock.method(AbortSignal, "timeout", ms => {
    assert.equal(ms, 60000);
    return deadline.signal;
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_, {signal}) => {
    (calls++ === 0 ? caller : deadline).abort();
    assert.equal(signal.aborted, true);
    signal.throwIfAborted();
  });
  const env = proxyEnv();
  const first = new Request(request("192.0.2.1"), {signal:caller.signal});
  assert.equal((await worker.fetch(first, env)).status, 499);
  assert.equal((await worker.fetch(request("192.0.2.1"), env)).status, 504);
  assert.equal(calls, 2);
});

test("shared input quota counts UTF-8 bytes atomically and rejected requests consume no shared allowance", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  const env = proxyEnv();
  const payload = JSON.stringify({ messages: [{role:"user", content:"नमस्ते 🌍"}] });
  const size = new TextEncoder().encode(payload).length;
  env.RATE_LIMITER = makeRateLimitNamespace({
    DAILY_CALL_LIMIT: 2, DAILY_OUTPUT_LIMIT: 2048, DAILY_INPUT_BYTES: 2 * size,
  });
  const send = (ip, data) => worker.fetch(request(ip, data), env);
  assert.equal((await send("192.0.2.8", payload + " ".repeat(size+1))).status, 429);
  const results = await Promise.all([1,2,3].map(i => send("192.0.2." + i, payload)));
  assert.deepEqual(results.map(r => r.status).sort(), [200,200,429]);
  assert.equal(upstream.mock.callCount(), 2);
  env.RATE_LIMITER = makeRateLimitNamespace({
    DAILY_CALL_LIMIT: 10, DAILY_OUTPUT_LIMIT: 5000, DAILY_INPUT_BYTES: size - 1,
  });
  assert.equal((await send("192.0.2.9", payload)).status, 429);
  assert.equal(upstream.mock.callCount(), 2);
});

test("chunked bodies stop at the first byte past 48 KiB without draining the stream", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  const env = proxyEnv();
  const exact = body.padEnd(48 * 1024);
  assert.equal((await worker.fetch(request("192.0.2.1", exact), env)).status, 200);
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(exact));
      controller.enqueue(new Uint8Array([32]));
    },
    cancel() { cancelled = true; },
  });
  const oversized = new Request(endpoint, {
    method: "POST", headers: request("192.0.2.2").headers, body: stream, duplex: "half",
  });
  assert.equal((await worker.fetch(oversized, env)).status, 413);
  assert.equal(cancelled, true);
  assert.equal(upstream.mock.callCount(), 1);
});

test("legacy daily counters carry forward at the maximum size until UTC reset", async t => {
  let day = 22000;
  t.mock.method(Date, "now", () => day * 86400000);
  let record = { day, calls: 1, tokens: 100 };
  const bucket = new RateLimitBucket({
    blockConcurrencyWhile: callback => callback(),
    storage: { get: async () => record, put: async (_, value) => { record = value; } },
  }, { DAILY_CALL_LIMIT: 10, DAILY_OUTPUT_LIMIT: 5000, DAILY_INPUT_BYTES: 49152 + 50 });
  const reserve = bytes => bucket.fetch(new Request("https://rate-limit/daily", {
    method: "POST", body: JSON.stringify({ bytes, tokens: 100 }),
  }));
  assert.equal((await reserve(51)).status, 429);
  assert.equal((await reserve(50)).status, 204);
  assert.deepEqual(record, { day, calls: 2, tokens: 200, bytes: 49202 });
  day++;
  assert.equal((await reserve(80)).status, 204);
  assert.deepEqual(record, { day, calls: 1, tokens: 100, bytes: 80 });
});

test("daily reservations serialize across IPs, cap output and reset at UTC midnight", async t => {
  let now = Date.UTC(2026, 5, 1, 23, 59, 59);
  t.mock.method(Date, "now", () => now);
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  const env = proxyEnv();
  env.RATE_LIMITER = makeRateLimitNamespace({ DAILY_CALL_LIMIT: 3, DAILY_OUTPUT_LIMIT: 2048, DAILY_INPUT_BYTES: 4194304 });
  const batch = async max => {
    const payload = JSON.stringify({ ...JSON.parse(body), max_tokens: max, stream: true });
    const requests = Array.from({length: 8}, (_, i) => worker.fetch(request("192.0.2." + i, payload), env));
    return (await Promise.all(requests)).map(r => r.status).sort();
  };
  assert.deepEqual(await batch(9000), [200,200,429,429,429,429,429,429]);
  assert.equal(upstream.mock.callCount(), 2);
  assert.equal(JSON.parse(upstream.mock.calls[0].arguments[1].body).max_tokens, 1024);
  now += 1000;
  assert.deepEqual(await batch(10), [200,200,200,429,429,429,429,429]);
  assert.equal(upstream.mock.callCount(), 5);
});

test("missing daily configuration, disabled budgets and storage outages prevent forwarding", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  const env = proxyEnv();
  env.RATE_LIMITER = makeRateLimitNamespace({});
  assert.equal((await worker.fetch(request("192.0.2.1"), env)).status, 503);
  env.RATE_LIMITER = makeRateLimitNamespace({ DAILY_CALL_LIMIT: 0, DAILY_OUTPUT_LIMIT: 500, DAILY_INPUT_BYTES: 4194304 });
  assert.equal((await worker.fetch(request("192.0.2.1"), env)).status, 429);
  const get = env.RATE_LIMITER.get;
  env.RATE_LIMITER.get = id => {
    if (id === "publisher-daily") throw Error("storage offline");
    return get(id);
  };
  assert.equal((await worker.fetch(request("192.0.2.1"), env)).status, 503);
  assert.equal(upstream.mock.callCount(), 0);
});

test("proxy origin checks reject unlisted browser origins", async () => {
  const response = await worker.fetch(
    new Request(endpoint, {
      method: "POST",
      headers: { Origin: "https://unlisted.example", "Content-Type": "application/json" },
      body,
    }),
    { OTARI_SERVICE_KEY: "synthetic-test-key" },
  );
  assert.equal(response.status, 403);
});

test("proxy fails closed when the Durable Object limiter is unavailable", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalled = false;
  globalThis.fetch = async () => {
    upstreamCalled = true;
    return Response.json({ choices: [] });
  };

  try {
    const missingBinding = await worker.fetch(request("198.51.100.77"), {
      OTARI_SERVICE_KEY: "synthetic-test-key",
    });
    assert.equal(missingBinding.status, 503);

    const failedBinding = await worker.fetch(request("198.51.100.77"), {
      OTARI_SERVICE_KEY: "synthetic-test-key",
      RATE_LIMITER: {
        idFromName: () => "synthetic-id",
        get: () => ({ fetch: async () => { throw new Error("synthetic unavailable"); } }),
      },
    });
    assert.equal(failedBinding.status, 503);
    assert.equal(upstreamCalled, false, "requests must not reach the model without a reservation");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("forged X-Forwarded-For cannot create new limiter identities", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  Date.now = () => 1_800_000_000_100;
  globalThis.fetch = async () => Response.json({ choices: [] });

  try {
    const env = proxyEnv("synthetic-forwarded-header-test-key");
    for (let index = 0; index < 12; index += 1) {
      const response = await worker.fetch(
        new Request(endpoint, {
          method: "POST",
          headers: {
            Origin: origin,
            "Content-Type": "application/json",
            "X-Forwarded-For": `198.51.100.${index}`,
          },
          body,
        }),
        env,
      );
      assert.equal(response.status, 200, `request ${index + 1} should be admitted`);
    }

    const blocked = await worker.fetch(
      new Request(endpoint, {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.254",
        },
        body,
      }),
      env,
    );
    assert.equal(blocked.status, 429, "a changed forwarded value must reuse the anonymous bucket");
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});

test("per-IP quotas are consistent across concurrent requests and expire", async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  globalThis.fetch = async () => Response.json({ choices: [] });

  try {
    const env = proxyEnv();
    const responses = await Promise.all(
      Array.from({ length: 30 }, () => worker.fetch(request("198.51.100.42"), env)),
    );
    assert.equal(responses.filter(response => response.status === 200).length, 12);
    assert.equal(responses.filter(response => response.status === 429).length, 18);

    const otherIp = await worker.fetch(request("198.51.100.43"), env);
    assert.equal(otherIp.status, 200, "a different IP has an independent bucket");

    now += 60_001;
    const afterExpiry = await worker.fetch(request("198.51.100.42"), env);
    assert.equal(afterExpiry.status, 200, "the minute window expires");
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});
