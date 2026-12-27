import assert from "node:assert/strict";
import test from "node:test";
import { createTurnEventStream, MAX_QUEUED_EVENTS } from "./execution-stream.js";
import { TraceBus } from "./trace.js";

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

test("unconsumed agent events stay bounded and retain the turn result", async () => {
  const trace = new TraceBus({ maxEvents: 10_000 });
  const stream = createTurnEventStream(trace, async () => {
    const run = trace.start("run", { streamToken: "queued-test", input: "test" });
    const agent = trace.start("agent", { parent: run, origin: "test", network: "test", agent: "top", invocation: "1", isTopFrontMan: true });
    const tool = trace.start("tool", { parent: agent, tool: "slow-progress", callId: "1", toolKind: "test" });
    for (let index = 0; index < MAX_QUEUED_EVENTS + 100; index++) {
      trace.note("tool_progress", { parent: tool, tool: "slow-progress", callId: "1", progress: index / 100, message: "working" });
    }
    trace.end(tool);
    trace.end(agent);
    trace.end(run);
    return { turnId: run };
  }, "queued-test");

  await pause(); // Let the run finish while the consumer is stalled.
  const events = [];
  for await (const event of stream) events.push(event);

  assert.ok(events.length <= MAX_QUEUED_EVENTS);
  assert.equal(events.at(-1).type, "turn.completed");
  assert.equal(events.at(-1).droppedEvents, 105);
  assert.equal(events.at(-1).result.turnId, events.at(-1).turnId);
});

test("adjacent model deltas coalesce while a consumer is stalled", async () => {
  const trace = new TraceBus();
  const stream = createTurnEventStream(trace, async () => {
    const run = trace.start("run", { streamToken: "delta-test", input: "test" });
    const agent = trace.start("agent", { parent: run, origin: "test", network: "test", agent: "top", invocation: "1", isTopFrontMan: true });
    const model = trace.start("model_call", { parent: agent });
    trace.update(model, { streamChunk: "hello " });
    trace.update(model, { streamChunk: "world" });
    trace.end(model);
    const second = trace.start("model_call", { parent: agent });
    trace.update(second, { streamChunk: "new call" });
    trace.update(second, { streamChunk: "x".repeat(4096) });
    trace.end(second);
    trace.end(agent);
    trace.end(run);
    return { turnId: run };
  }, "delta-test");

  await pause();
  const events = [];
  for await (const event of stream) events.push(event);
  assert.deepEqual(events.filter(e => e.type === "agent.output.delta").map(e => e.delta),
    ["hello world", "new call", "x".repeat(4096)]);
  assert.equal(events.find((event) => event.type === "agent.output.delta").delta, "hello world");
});
