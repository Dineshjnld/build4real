import test from "node:test";
import assert from "node:assert/strict";
import { Engine } from "./engine.js";
import { ActionRegistry } from "./actions.js";
import { dispatchToolCall } from "./runner.js";

test("a published link cannot widen another network's origin policy", async () => {
  const base = "https://caller.example";
  const peer = "https://board.example";
  const engine = new Engine({originUrl:base});
  const target = peer + "/board";
  const network = {name:"local",config:{links:{board:target}},getLink:()=>target,setLink(){}};
  const resolve = manifest => engine.resolveLink("board",network,base,null,null,manifest);
  assert.equal(await resolve({allowed_peers:[peer]}), target);
  await assert.rejects(resolve({allowed_peers:[]}), /Policy/);
  await assert.rejects(resolve({allowed_peers:[peer],peer_policy:{mode:"closed"}}), /Policy/);
  await assert.rejects(resolve({allowed_peers:[peer],peer_policy:{mode:"allowlist",deny_origins:[peer]}}), /Policy/);
});

test("an explicit network name never falls back to an alias or sole network", async t => {
  const engine = new Engine({originUrl:"https://caller.example"});
  t.mock.method(globalThis, "fetch", async () => Response.json({networks:[{name:"board"}]}));
  await assert.rejects(engine._normalizeLinkTarget("board","https://board.example/wrong"), /No published network/);
  assert.equal(await engine._normalizeLinkTarget("board","https://board.example/%62oard"),"https://board.example/board");
});

test("top-level network selection rejects unknown and ambiguous published names before compilation", async t => {
  const engine = new Engine({originUrl:"https://caller.example"});
  t.mock.method(globalThis, "fetch", async () => Response.json({networks:[{name:"board"},{name:"board"}]}));
  await assert.rejects(engine.loadTop("other"), /No published network/);
  await assert.rejects(engine.loadTop("board"), /ambiguous/);
  assert.equal(engine.top, null);
});

function websiteFixture(effect, execute, confirm) {
  const actions = new ActionRegistry();
  const scope = { base:"https://example.invalid", network:"local" };
  const ref = actions.register(scope, {
    name:"sample", description:"Test operation", effect,
    inputSchema:{type:"object", properties:{city:{type:"string"}, count:{type:"integer"}}},
  }, execute);
  const ctx = { actions, baseOrigin:scope.base, network:{name:scope.network}, isTop:true,
    manifest:{actions:{agentTools:["sample"]}}, confirmWebsiteActions:confirm };
  return (composition,args) => dispatchToolCall({...ctx, composition}, {kind:"website",ref},args);
}

test("sibling website writes share a reservation before review and across later model steps", async () => {
  let approvals = 0, writes = 0;
  const run = websiteFixture("write", () => ({saved:++writes}), async () => { approvals++; return true; });
  const turn = {};
  const args = {city:"Hyderabad",count:1};
  const [first, repeat] = await Promise.all([run(turn,args), run(turn,{count:1,city:"Hyderabad"})]);
  assert.equal(first.status,"succeeded");
  assert.equal(repeat.status,"not_started");
  assert.equal((await run(turn,args)).status,"not_started");
  assert.equal(approvals,1);
  assert.equal(writes,1);
  assert.equal((await run(turn,{...args,count:2})).status,"succeeded");
  assert.equal((await run({},args)).status,"succeeded");
  assert.equal(approvals,3);
  assert.equal(writes,3);
});

test("a declined or uncertain write cannot be retried automatically in the same turn", async () => {
  for (const approved of [false,true]) {
    let approvals = 0, writes = 0;
    const run = websiteFixture("irreversible", () => { writes++; throw Error("No receipt"); },
      async () => { approvals++; return approved; });
    const turn = {};
    assert.equal((await run(turn,{})).status,approved ? "unknown" : "cancelled");
    assert.equal((await run(turn,{})).status,"not_started");
    assert.equal(approvals,1);
    assert.equal(writes,Number(approved));
  }
});

test("repeated reads still reflect updated website state", async () => {
  let revision = 0;
  const run = websiteFixture("read", () => ({revision:++revision}));
  const turn = {};
  assert.equal((await run(turn,{})).result.revision,1);
  assert.equal((await run(turn,{})).result.revision,2);
});

const actionPresentation = () => ({
  components: [{ id: "proposal", kind: "action", action: "sample", arguments: {} }],
});

test("evicting an old action presentation also releases its submission receipt", () => {
  const state = {
    actionPresentations: new Map(),
    actionSubmissions: new Map(),
  };

  for (let i = 0; i < 24; i++) {
    Engine.prototype.rememberActionPresentation.call(state, {
      turnId: `turn-${i}`,
      presentation: actionPresentation(),
    });
  }
  state.actionSubmissions.set("turn-0:proposal", Promise.resolve([{ status: "confirmed" }]));
  state.actionSubmissions.set("turn-1:proposal", Promise.resolve([{ status: "confirmed" }]));

  Engine.prototype.rememberActionPresentation.call(state, {
    turnId: "turn-24",
    presentation: actionPresentation(),
  });

  assert.equal(state.actionPresentations.size, 24);
  assert.equal(state.actionPresentations.has("turn-0"), false);
  assert.equal(state.actionPresentations.has("turn-24"), true);
  assert.equal(state.actionSubmissions.has("turn-0:proposal"), false);
  assert.equal(state.actionSubmissions.has("turn-1:proposal"), true);
});

test("action receipts obey the same 24-entry history cap as agent turns", async () => {
  const state = {
    actionPresentations: new Map([["turn-current", actionPresentation()]]),
    actionSubmissions: new Map(),
    actions: {
      prepare: () => ({ action: "sample" }),
      execute: async () => [{ status: "confirmed", slyData: { private: "value" } }],
    },
    onActionConfirm: async () => true,
    history: Array.from({ length: 24 }, (_, i) => ({ role: "user", content: `message-${i}` })),
    trace: { note() {} },
  };

  await Engine.prototype.submitActions.call(state, {
    turnId: "turn-current",
    componentId: "proposal",
  });

  assert.equal(state.history.length, 24);
  assert.equal(state.history[0].content, "message-1");
  assert.match(state.history.at(-1).content, /Browser action receipts/);
  assert.doesNotMatch(state.history.at(-1).content, /private/);
});
