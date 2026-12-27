# Agent communication

Updated 2026-12-27. This document describes communication paths currently present in the checkout. It does not imply that optional providers or hosted services are configured.

## Agent turn flow

The browser `Engine` holds one conversation and starts a turn through `runTurn()` or `streamTurn()`. The top agent can delegate to reachable network peers and registered tools. Calls are bounded to four remote network calls, one call per peer, 24 agent calls and a 90-second turn deadline. Parallel tool calls are limited to four and require each tool to declare parallel safety; other calls run in order.

`streamTurn()` projects the local trace into typed lifecycle events: turn start/completion, agent and tool start/completion/failure, progress, steering and top-agent output deltas. Specialist model deltas are marked developer-visible. Adjacent deltas for the same top agent coalesce while the consumer is behind. The queue holds at most 2,048 events; under sustained backlog it removes the oldest queued output delta or tool-progress event when possible, otherwise the oldest event, and records the count on the terminal event. This affects progress detail only; the final `runTurn()` result remains available. The UI consumes the stream to update its status display.

The trace bus is separate from the turn event queue. Trace history retains at most 5,000 events and 2,000 spans by default. Trace export is an explicit local download and can contain private prompts, tool arguments and result previews.

## User steering and permissions

The per-turn steering side channel accepts at most eight messages, 2,000 characters per message and 8,000 characters total. The top agent can interrupt an active model request and incorporate the new instruction. A tool already started is not replayed or interrupted by this path, which avoids duplicate side effects. Steering is recorded in local trace data.

Model output cannot grant itself permission. Website writes are action proposals submitted through the browser review UI; the browser displays the action and arguments and executes it only after review. Returned receipts, not model text, establish completion. Third-party MCP calls use a separate origin disclosure and consent path. Agent peer calls receive only declared, allowlisted context fields.

## Provider and private data boundaries

Conversation history is held in browser memory and capped to 24 messages. It is not a shared server-side conversation store in the reviewed path. A prompt and retained conversation can leave the browser for the selected model provider. Users should not place private workspace details into general model chat without reviewing the destination and disclosure.

BYOK keys are sent only to the configured provider/router. Publisher-funded proxy requests use a separate Cloudflare Worker and Durable Object per-IP limiter; the Worker is not protected by Rust session authentication, and the per-IP limit is not a global provider spend ceiling. The local Rust chat route reads a local OpenAI key and is disabled in hosted mode. Provider outages do not disable deterministic search and local planning paths.

## Workspace update stream

`GET /api/referrals/stream` is an authenticated Server-Sent Events stream for workspace invalidation. It emits only the `sync` signal; clients refetch authoritative state through a separate request. It does not carry private messages or confer access. Each snapshot request is authenticated again. Connections are limited to six active tabs per member and expire after five minutes. PostgreSQL notifications wake a per-process coalescing hub; each instance has its own listener and hub.

This stream is not a general-purpose agent-to-agent communication channel, durable message queue or delivery guarantee. Reconnection and state reconciliation are needed after a missed signal. Durable multi-instance messaging, notification delivery and idempotent approval records remain future work.

## Current limits

- Turn events and conversation history are in process/browser memory and do not resume after reload.
- Python agent concurrency is per process; it is not a distributed scheduler.
- Provider quotas and spend ceilings are not globally coordinated for every model route.
- There is no durable agent-message inbox or cross-instance conversation delivery guarantee.
- Remote observability must redact prompts, tool arguments, identifiers and results before transmission.
