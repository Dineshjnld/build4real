# Agent runtime and communication

Updated 2026-12-27. This maps the checked-in runtime; it does not claim that every optional provider or local service is deployed.

## Execution paths

- The browser's Build4Real agent uses the JavaScript `Engine` and network manifests. The public search and planning paths can use deterministic local data and tools. Model calls are optional and use the provider configured by the user or a separately configured proxy.
- `Engine.runTurn()` bounds one turn to four remote network calls, one call per peer, 24 agent calls and a 90-second deadline. Independent tool calls may run concurrently up to four when every tool declares itself safe for parallel execution. Other calls are serialized; results merge in call order.
- Tools are resolved through the action registry. Definitions include schemas and effects. Website actions that can write require the current user review callback. Third-party MCP calls have a separate disclosure and consent path. Coded tools receive only explicitly allowed private context fields.
- Action proposals and their idempotency receipts are retained together for at most the latest 24 turns. Evicting a proposal also releases its cached submission promise and receipt; resetting chat clears both maps.
- `streamTurn()` exposes a typed async event stream with received/applied steering, agent lifecycle, tool lifecycle and top-agent answer deltas. Specialist model deltas are tagged developer visibility. Normal callers can keep using the final-result `runTurn()` promise.
- The per-turn stream coalesces adjacent answer deltas and caps its queued events at 2,048, recording dropped progress detail on the terminal event so stalled UI consumers cannot grow memory without bound.
- Running-turn guidance is bounded to eight accepted messages, 2,000 characters per message and 8,000 characters total for the turn. Limits apply across the full turn, including messages already applied, so repeated steering cannot grow retained context without bound.
- The Python map service is separate from browser agent turns. It binds to loopback, checks exact Host and Origin, caps body size at 640 bytes and bounds worker and model-call concurrency. Basic map planning and offline shortlist parsing use dependency-light deterministic Python. OpenAI Agents SDK and Google ADK are imported only for their explicit model-backed routes. The local shortlist path needs neither SDK nor an external model; it does not provide a shared distributed scheduler.

## Communication and private state

See [`agent-communication.md`](agent-communication.md) for event queue bounds, steering, workspace invalidation and cross-agent communication limits.
See [`agent-memory.md`](agent-memory.md) for stored matching preferences, schedule data, cascade behavior and the current absence of model-generated persistent memory.

- Conversation history is held in the JavaScript Engine and capped to the latest 24 messages, including browser action receipts. The runtime has no server-side shared conversation store in the reviewed path.
- `sly_data` is private per-network context. Manifests declare allowed keys for downstream reads and upstream writes. Coded tools receive no private context by default. Action receipts remove their private `slyData` before entering model-readable history.
- Model calls can send user-entered prompts and conversation history to the selected provider. This is a user choice and should be described in the UI. Provider credentials stay in the browser's BYOK setup for that path; a publisher-funded public proxy has a separate abuse and cost boundary.
- The optional Gemini map route passes its key through the ADK model's client configuration rather than process-wide environment state. This uses the `Gemini.client_kwargs` field documented in the pinned [google-adk 2.17.1 source](https://github.com/google/adk-python/blob/v2.17.1/src/google/adk/models/google_llm.py#L114-L150). Provider inference and credentials remain optional; no live Gemini call has been verified.
- Structured trace data is local to the browser runtime. Trace export is an explicit user action and can contain prompts, tool arguments, error text and result previews. Treat downloaded trace files as private. The in-memory history is now bounded to 5,000 events and 2,000 spans by default; exports indicate how many old events were dropped.

## Safety properties and gaps

- A question in chat cannot grant permission by itself. Consequential actions must pass an action review or explicit third-party consent gate, and the browser does not trust a model's natural-language claim that an action succeeded.
- Remote calls, per-peer calls, model deadlines, tool schemas, parallel-safety declarations and private-context allowlists make useful execution boundaries. They do not create a durable approval ledger or cross-instance coordination.
- Trace retention remains in-process. WebAuthn ceremonies, passkey-start throttling and GitHub repository preview quotas use PostgreSQL coordination shared across app replicas. Python concurrency controls still belong to one process. Other outbound model/provider budgets still need shared global accounting and idempotent write semantics.
- The configured event stream uses per-turn run tokens to avoid attaching concurrent runs to the wrong stream. The event projection exposes only the top agent's model deltas as user-visible output.
- The interface has safe activity labels and metadata helpers, but trace exports remain raw diagnostic records. Any future remote observability pipeline must redact and minimize prompts, args, identifiers, provider details and tool results before transmission.

## Improvement direction

1. Keep permissions in typed action definitions and server-side authorization; never let model output act as an authorization token.
2. Add explicit per-provider data disclosure, retention and user controls before sending workspace content to a remote model.
3. Introduce durable idempotency and approval records with the database before supporting consequential actions at multiple instances.
4. Add shared quotas and provider-level spend caps before enabling publisher-funded model access.
5. Instrument latency and tool outcomes with privacy-minimized aggregates. Establish real workload measurements before tuning concurrency or claiming capacity.
6. Keep independent deterministic workflows available when optional SDKs or model providers are unavailable.

### Duplicate website writes

Both browser runners reserve each registered website write before requesting confirmation. The key combines the scoped action reference and validated public arguments with object keys sorted recursively. Array order matters. The reservation belongs to one user turn and covers sibling agents and subsequent model steps sharing that turn. Private context stays out of the key and a change to private context alone cannot trigger a second write.

An identical attempt returns `not_started` even when the first operation was declined, is still pending or has an unknown outcome. The agent must consult the first receipt before reporting success. Reads remain fresh. A new turn requires fresh review for a new write. This in-memory protection does not survive a reload or coordinate multiple clients.
