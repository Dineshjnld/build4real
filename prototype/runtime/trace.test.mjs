import assert from "node:assert/strict";
import test from "node:test";
import { TraceBus } from "./trace.js";

test("trace history is bounded and exports truncation metadata", () => {
  const trace = new TraceBus({ maxEvents: 3 });
  trace.note("one");
  trace.note("two");
  trace.note("three");
  trace.note("four");

  assert.deepEqual(trace.events.map((event) => event.kind), ["two", "three", "four"]);
  assert.equal(trace.export().truncated, true);
  assert.equal(trace.export().droppedEvents, 1);
});

test("trace span lookup remains available for recent spans and prunes older completed spans", () => {
  const trace = new TraceBus({ maxSpans: 2 });
  const first = trace.start("tool", { tool: "first" });
  trace.end(first);
  const second = trace.start("tool", { tool: "second" });
  trace.end(second);
  const third = trace.start("tool", { tool: "third" });
  trace.end(third);

  assert.equal(trace.spans.size, 2);
  assert.equal(trace.spans.has(first), false);
  assert.equal(trace.spans.get(third).tool, "third");
});
