# Build4Real | Agent stack decision record

20 December 2026 · Scope is the contribution finder. Recommendations are based on primary project documentation, the existing implementation and a local matching experiment. No framework-wide performance competition or compliance certification is implied.

## Choose a small browser network and a strict service boundary

**Decision.** Keep Cognizant's browser runtime for portable network execution. Use JavaScript for the six-row finder, an optional Rust/Wasm kernel for batch filtering and a future Rust service for authoritative state. Prefer ordinary typed functions for deterministic steps. An LLM is useful for resolving intent and explaining uncertainty. Do not let it decide which records are visible, whether a role is open or whether someone consented.

The [opening specification](https://github.com/cognizant-ai-labs/agentic-web/blob/e4a8727/docs/worldwide_agentic_web_mvp_spec.md) and [current reference implementation](https://github.com/cognizant-ai-labs/agentic-web/tree/588a6b1) drive the browser design. A standalone backend orchestration service would omit the most important challenge behavior. The current manifest has no approved peers and the prototype does not call another website's agent. No public URL, default funded inference, official conformance result or live-model result is claimed.

### User experience

1. Ask “What could you finish this week?” Accept a plain sentence or explicit filters. Show interpreted role, minutes, time zone if needed and whether remote work is required as editable values. Ask only for missing constraints. Resolve “under two hours” to at most 119 whole minutes and “up to two” to 120.
2. Search existing local tasks immediately. Before a partner request explain the destination, purpose and data that would leave. Offer a local-only path. Keep user identity, private notes and exact location out of discovery.
3. Present up to three evidence cards. Show source, last check, duration, reviewer status and acceptance test. Use plain labels for confirmed, unknown and conflicting evidence. Prioritize an accessible list and use the map for context, with text alternatives.
4. At selection recheck revision and availability. If changed, explain the change and preserve the draft. Never silently transfer approval to a different task. On success display a receipt that distinguishes a local save, a submitted application and a confirmed assignment.
5. Measure completed first contributions and time to a valid task. Keep deterministic forms available through model outages. Preserve free access without paid ranking.

## Technology research and decisions

Each link points to upstream documentation or source. Selection criteria are challenge compatibility, minimum data disclosure, implementation complexity, measurable latency and portability. Protocols have different responsibilities. Adding more protocols does not improve conformance by itself.

| Area | Decision and alternatives | Adoption trigger |
|---|---|---|
| Browser composition | [Cognizant runtime](https://github.com/cognizant-ai-labs/agentic-web/tree/588a6b1/skills/agentify-website/runtime) owns the agent graph. Use the public manifest, named networks and registered site actions. | Keep unchanged and pin the revision. Test upgrades separately. |
| Tool protocol | [Rust MCP SDK](https://github.com/modelcontextprotocol/rust-sdk) for an optional read-only public task adapter. Direct registered actions are enough in one page. | At least one real external consumer needs the same tool outside the browser. |
| Remote collaboration | [A2A](https://a2a-protocol.org/latest/specification/) offers remote agent discovery and task lifecycles. It differs from loading a peer graph in the caller's browser. | Add an isolated gateway for long-running partner jobs only. No automatic fallback to a remote agent. |
| User interaction | [AG-UI](https://github.com/ag-ui-protocol/ag-ui) could standardize streamed events across several clients. [ACP](https://github.com/agentclientprotocol/agent-client-protocol) is relevant to editors. | Keep native UI events now. Consider ACP only for a future repository editor assistant. |
| Rust orchestration | [Rig](https://github.com/0xPlaygrounds/rig) is a candidate for provider abstraction and typed tools. Use Axum, Tokio and typed Rust enums for domain transitions. | Trial Rig on a read-only provider comparison. Do not duplicate the browser planning loop. |
| Python and .NET alternatives | [LangGraph](https://github.com/langchain-ai/langgraph) for durable graphs, [Pydantic AI](https://github.com/pydantic/pydantic-ai) for typed evaluation and [Microsoft Agent Framework](https://github.com/microsoft/agent-framework) for teams already operating that ecosystem. | Compare offline on identical fixtures if workflow complexity rises. Avoid a second production control plane today. |
| Durability | Transactional Postgres outbox, leases and idempotent consumers first. [Temporal Rust SDK](https://github.com/temporalio/sdk-rust) is an escalation path. | Verify SDK maturity and required features at a pinned revision before adopting multi-day replay workflows. |
| Structured contracts | JSON Schema with strict Rust deserialization and semantic validation. Compare [BAML](https://github.com/BoundaryML/baml) for multi-language extraction and [Guardrails](https://github.com/guardrails-ai/guardrails) for secondary output checks. | Explicit catalogs of trusted fields and destinations remain mandatory regardless of format. |
| Runtime policy | [Cedar](https://github.com/cedar-policy/cedar) is suitable for in-process Rust principal/action/resource checks. [OPA](https://github.com/open-policy-agent/opa) fits shared policy across a heterogeneous fleet. | Start with typed deny-by-default rules and SQL row policies. Add one policy language when grants become delegated or cross-service. |
| Inference | [llama.cpp](https://github.com/ggml-org/llama.cpp) for a single host, [WebLLM](https://github.com/mlc-ai/web-llm) for optional on-device WebGPU, [vLLM](https://github.com/vllm-project/vllm) for concurrent GPU requests. [Dynamo](https://github.com/ai-dynamo/dynamo) targets substantially larger deployments. | First compare cost per successful task, time to first token, structured-call accuracy and memory. Check model license separately. Never require a large local download to browse. |
| Rust ML | [Candle](https://github.com/huggingface/candle) or [ort](https://github.com/pykeio/ort) for model-compatible local embedding or reranking jobs. [node-llama-cpp](https://github.com/withcatai/node-llama-cpp) adds another native binding if inference belongs in Node. | Prefer isolated inference over running heavy model work in async HTTP handlers. |
| Retrieval | Postgres full text and exact skill aliases first. [pgvector](https://github.com/pgvector/pgvector) and reciprocal rank fusion for semantic misses. Compare [rerankers](https://github.com/AnswerDotAI/rerankers) offline. | Require improved held-out Recall@10 and ranked relevance after authorization filtering. Never mix private applicant vectors into public retrieval. |
| Extensions | [Rust Wasm target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) for our numeric kernel. [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen) for richer bindings if necessary. [Wasmtime](https://github.com/bytecodealliance/wasmtime) for bounded server extensions. | No downloaded executable peer plugins. Separate reviewed code from portable data-only networks. |
| Evaluation | [Promptfoo](https://github.com/promptfoo/promptfoo) and deterministic assertions for offline scenarios. [TensorZero](https://github.com/tensorzero/tensorzero) if inference experiments need managed routing and feedback. [Phoenix](https://github.com/Arize-ai/phoenix) is a possible tracing alternative pending license review. | Select a single telemetry route. Verify component and edition licenses. No raw prompt capture by default. |
| Delivery | [Cosign](https://github.com/sigstore/cosign) for artifact identity and [OpenTelemetry](https://opentelemetry.io/docs/specs/semconv/gen-ai/) for spans. | Validate expected identity and issuer. Pin semantic convention revision. Keep messages, credentials, location and private IDs out of telemetry. |

## Agent patterns applied to one task

**Router → constraints → tools → evidence → decision.** Route to one specialist only when it adds independent work. Parallelize independent approved reads within a shared deadline. Never delegate additional privileges. A single graph handles a request. A private session owns its own preference state. A checkpoint stores IDs, versions and remaining budget, with a fresh authorization check on resume.

- For hard constraints use explicit predicates. Unknown task duration cannot satisfy a maximum duration. A model can suggest alternate filters but cannot silently apply them. An unsupported skill must trigger clarification instead of “Any”.
- Separate model interpretation from execution. Require exact tool schema, intent-bound arguments and server-side equality with the user-confirmed filters for any sensitive action. A valid schema alone does not guarantee faithful interpretation. This prototype validates the tool arguments but does not independently bind model arguments to natural-language intent.
- For the proposed two-origin demo, peer A and peer B return task ID, canonical URL, status, revision, acceptance checks, duration and expiry. Visitor authorizes each origin independently. The caller runs the named data-only network locally. Return public task fields only. Do not forward keys, identity, private notes, raw prompts or inferred profile data. Any cloud model still receives the conversation sent to it. Disclose this difference clearly.
- Validate returned IDs against a current authorized snapshot. An independent deterministic verifier checks claim support and freshness. If a peer fails, label coverage partial. If sources conflict, show both and refuse automatic verification. If the role was taken, recheck the second candidate before asking for new consent.
- Keep a bounded loop. Suggested ceiling is two external peer reads, six tool reads, a wall-clock deadline and a per-user spend limit with a cancellation path. The existing network's max_steps is not a substitute for those independent budgets. Do not count time spent reviewing a consent prompt as inference time.
- A future write service should resolve actor and scope from the server session, authorize under current policy and require a single-use approval bound to actor, task revision, effect, destination, payload and expiry. Use one transaction for conditional assignment, event and receipt. An uncertain delivery requires reconciliation before retry. Do not give the browser model database or service credentials.

## Security design review

Apply the [OWASP agentic risk categories](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/) and [MCP security guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices). Treat partner text as untrusted even after the partner is allowlisted. The browser is not the final authority over shared state.

| Risk | Present in this version | Required for production |
|---|---|---|
| Goal hijack and tool misuse | Only one read action. Explicit parameters, fixed field projection, three records maximum. | Bind intent to approved scope. Verify every claimed task ID. Reject unknown operations. |
| Identity and privilege | No public write or private account tool. | Short-lived audience-bound tokens, no token passthrough, least privilege, per-resource checks and revocation. |
| Supply chain and code execution | Pinned upstream runtime copy. No-import Rust filter. UI renders task fields as text. | Signed artifacts and lockfiles, isolated build, review origin and tool schema drift, restrict script and worker sources. |
| Poisoned memory and disclosure | No long-term agent memory in the task action. Reviewer and internal fields omitted. | Per-purpose storage, expiry, deletion propagation, no raw prompt logs. Verify provider retention and consent. |
| Cross-agent trust | Empty allowed peer list. | Named HTTPS peers, no ambient cookies on public reads, explicit new-origin approval, bounded response and no unattended redirects. |
| Cascading failure | JavaScript fallback and manual finder. | Separate concurrency pools, one retry owner, circuit breaker, backpressure, stop switches and fallback UI. |
| Human overtrust and runaway behavior | Fictional task labels, no outbound application. | Show exact field disclosure before transfer, stale-result warnings, receipts, anomaly alert and immediate disable control. |

Before collecting real data, apply the workspace India privacy playbook and legal review. Review location inference, age, processor agreements, purpose, grievance handling and withdrawal separately. A Wasm module or a local agent graph does not make remote inference private.

## Performance experiment

Rust 1.100.1 compiled fit.rs to a 629-byte Wasm artifact. No global PATH change. The function receives only packed flags and duration, never prompt text. A fixed 4,096-word exchange area bounds the kernel. A page may use multiple chunks. The small current dataset takes the JavaScript path. The batch path is preloaded when initial task count reaches 4,096 and falls back if loading fails. That cutover is provisional.

Measured on this Windows machine with synthetic data. Node 24.14 x64 measured 11 timed samples after four warmups. Chrome ran 21 timed samples after four warmups per pass in reversed order. Each browser pass repeated the six fixture types to reach 100,000 rows. See [benchmark](bench.mjs) and [browser checks](check.py).

| Workload | JavaScript median | Rust/Wasm median |
|---|---:|---:|
| Node, six packed records | 0.000257 ms | 0.000280 ms |
| Node, 100,000 packed records | 0.768 ms | 0.467 ms |
| Chrome, 100,000 packed records, last two passes per engine | 1.2 ms | 0.8–0.9 ms |
| Chrome, 100,000 records including numeric packing | 4.8–5.1 ms | 4.5–4.7 ms |

This measures eligibility mask creation only. Excludes downloads, Wasm compilation, sorting, rendering, inference and real provider latency. An earlier object conversion using Uint32Array.from with a mapper took roughly 19–24 ms including filtering. Indexed packing gave the largest apparent improvement. Timings fluctuate with runtime load and JIT. No universal speedup is established. Production should query bounded result windows at the server and avoid sending 100,000 private records to a browser.

## Evidence and next decisions

Verified with [Node tests](tests.mjs) and Chrome. Both engines matched an independent expected mask on 210 boundary combinations plus malformed words. The browser check verified a 100k batch result, selection, stale task removal, literal text handling, mobile page width and both approval paths through the actual runtime registry. These tests do not exercise model tool selection, live credentials, a second origin, tenant isolation or a production deployment.

1. **Next release gate.** Exercise two controlled HTTPS peers, denial, cycles, limits and visibility of failures. Run the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/588a6b1/conformance) on the published site and separately record a peer run. A checker pass cannot prove the entire journey.
2. **Model bake-off.** Freeze 200 reviewed prompts with 25% held out. Compare a deterministic parser, small local model and hosted model on identical tool contracts. Include strict time boundaries, multi-skill requests, mixed languages, conflicting sources, canceled grants and unavailable tools. Report correct actions, unsupported claims, p95 end-to-end latency and cost per confirmed fit. Reject any build with unauthorized side effects or invented IDs.
3. **Service gate.** Build the Axum/SQLx/PostGIS transaction path only after pinning identity and receipt contracts. Race 100 requests for one slot. Require one assignment and one logical notification. Test deletion during retrieval and retries. Keep the task finder accessible during inference failure.
4. **Expansion gate.** Add semantic retrieval, scheduled digests and remote job adaptation one at a time only when held-out outcomes improve, privacy remains intact and rollback is documented.
