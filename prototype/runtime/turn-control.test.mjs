import test from "node:test";
import assert from "node:assert/strict";
import { LlmClient } from "./llm.js";
import { externalModelStep, executeToolCalls } from "./runner.js";

test("both runners reject duplicate IDs and oversized batches before dispatch", async () => {
  const call = {name:"example",args:{},id:"one"};
  await assert.rejects(executeToolCalls({}, [call,call]), /duplicate/);
  await assert.rejects(executeToolCalls({}, Array(33).fill(call)), /budget/);
  await assert.rejects(executeToolCalls({}, [call,{...call,args:[]}]), /Invalid tool/);
});

test("bundled LangChain runner dispatches only complete calls within the local step limit", async t => {
  const {runAgentLangChain} = await import("./generated/agent-runner.bundle.js");
  let frames, dispatched = 0;
  t.mock.method(globalThis, "fetch", async () => new Response(frames.shift().replaceAll("\n","\n\n")+"data: [DONE]\n\n", {
    headers:{"Content-Type":"text/event-stream"},
  }));
  const ctx = {
    network:{config:{},getAgentSpec:()=>({max_steps:5})}, maxSteps:2,
    trace:{start(){},update(){},end(){},note(){},fail(){}},
    mock:true,routerBaseUrl:"https://model.invalid/v1",defaultModel:"test-model",
  };
  const run = () => runAgentLangChain(ctx,"test","hello",null,[],{
    buildToolTable:()=>({toolByName:new Map(),toolSchemas:[]}),
    runInterruptibleModelCall:externalModelStep(ctx,"test"),
    executeToolCalls:async (_,calls)=>{
      dispatched++;
      return calls.map(c=>({...c,content:"ok"}));
    },
  });
  const valid = frame([piece(0,'{"q":"ok"}')],"tool_calls");
  frames = [valid,'data: {"choices":[{"index":0,"delta":{"content":"done"},"finish_reason":"stop"}]}\n'];
  assert.equal(await run(),"done");
  assert.equal(dispatched,1);
  for (const bad of [frame([piece(0,'{"q":"ok"')],"tool_calls"),frame([piece(0,"{}")],"length"),frame([piece(0,"{}")])]) {
    frames = [bad];
    await assert.rejects(run(), /Incomplete model|Invalid tool/);
  }
  ctx.maxSteps=1;
  frames=[valid];
  await assert.rejects(run(), /step budget/);
  assert.equal(dispatched,1);
});

const frame = (tool_calls, finish_reason = null) =>
  "data: " + JSON.stringify({choices:[{index:0,delta:{role:"assistant",tool_calls}, finish_reason}]}) + "\n";
const piece = (index, args) => ({index, type:"function",id:"id-"+index, function:{name:"lookup",arguments:args}});
const parse = text => new LlmClient({})._readSse(new Response(text));

test("interrupted or malformed tool batches never return dispatchable calls", async () => {
  const first = frame([piece(0, "{}")]);
  for (const stream of [
    first, first+"data: {broken\ndata: [DONE]\n",
    first+frame([piece(1, '{"private":"sample"')], "tool_calls"),
    first+frame([piece(1, '[]')], "tool_calls"),
    first+frame([], "length")+"data: [DONE]\n",
    first+'data: {"error":{"message":"sample"}}\n',
    frame([piece(32, "{}")], "tool_calls"),
    frame([], "tool_calls"),
  ]) {
    await assert.rejects(parse(stream), error => !error.message.includes("sample"));
  }
});

test("interleaved complete tool arguments preserve provider ordering and empty calls", async () => {
  const first = frame([piece(1, ""), piece(0, '{"city":')]);
  const last = frame([{index:0,function:{arguments:'"Hyderabad"}'}}], "tool_calls");
  const result = await parse(first+last+'data: [DONE]\n');
  assert.deepEqual(result.toolCalls.map(t => [t.id,t.function.arguments]), [
    ["id-0",'{"city":"Hyderabad"}'], ["id-1","{}"],
  ]);
});

test("stream ends on DONE without waiting for disconnect or accepting late deltas", {timeout:2000}, async () => {
  let cancelled = false;
  const delta = text => 'data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n';
  const bytes = new TextEncoder().encode(delta("Hi 🌍")+"data: [DONE]\r\n"+delta("late"));
  const body = new ReadableStream({
    start(c) {
      for (const byte of bytes) c.enqueue(Uint8Array.of(byte));
    },
    cancel() { cancelled = true; },
  });
  const result = await new LlmClient({})._readSse({body});
  assert.equal(result.content, "Hi 🌍");
  assert.equal(cancelled, true);
  assert.equal(body.locked, false);
});

test("aborting a pending read releases the stream even when cancellation stalls", {timeout:2000}, async () => {
  const stop = new AbortController();
  const body = new ReadableStream({ cancel() { return new Promise(() => {}); } });
  const pending = new LlmClient({})._readSse({body}, null, null, stop.signal);
  stop.abort();
  await assert.rejects(pending, {name:"AbortError"});
  assert.equal(body.locked, false);
});

test("a final usage record without a newline survives EOF", async () => {
  const response = new Response('data: {"choices":[{"finish_reason":"stop"}]}\ndata: {"usage":{"completion_tokens":7}}');
  const result = await new LlmClient({})._readSse(response);
  assert.deepEqual(result.usage, {completion_tokens:7});
  assert.equal(response.body.locked, false);
});
import {
  MAX_STEERING_MESSAGES,
  MAX_STEERING_MESSAGE_CHARS,
  MAX_STEERING_TOTAL_CHARS,
  TurnControl,
} from "./turn-control.js";

test("steering accepts trimmed input and wakes a waiting model call", async () => {
  const control = new TurnControl();
  const wait = control.watch();
  assert.equal(control.steer("  focus on remote roles  "), true);
  await wait.promise;
  assert.equal(control.drain()[0].text, "focus on remote roles");
  assert.equal(control.accepted.length, 1);
});

test("steering bounds lifetime message count, per-message size, and total text", () => {
  const control = new TurnControl();
  assert.equal(control.steer("x".repeat(MAX_STEERING_MESSAGE_CHARS + 1)), false);
  for (let i = 0; i < MAX_STEERING_MESSAGES; i++) {
    assert.equal(control.steer("x".repeat(1000)), true);
    control.drain();
  }
  assert.equal(control.steer("one more"), false);

  const budgeted = new TurnControl();
  for (let i = 0; i < MAX_STEERING_TOTAL_CHARS / MAX_STEERING_MESSAGE_CHARS; i++) {
    assert.equal(budgeted.steer("x".repeat(MAX_STEERING_MESSAGE_CHARS)), true);
  }
  assert.equal(budgeted.steer("y"), false);
});

test("steering rejects empty input and input after the turn closes", () => {
  const control = new TurnControl();
  assert.equal(control.steer("  "), false);
  control.close();
  assert.equal(control.steer("late update"), false);
});
