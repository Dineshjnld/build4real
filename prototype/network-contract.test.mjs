import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readProjectBrief,readReferralExample,registerActions} from './site-actions.js'
import {tasks} from './board.js'
import {questions} from './assets/referral-agents.js'

const doc=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'))
test('all four website reads are reachable, declared and registered exactly once',()=>{
 const manifest=doc('./agent-manifest.json')
 const [entry]=manifest.networks
 const graph=doc(entry.hocon)
 const catalog=new Map()
 registerActions({register:cap=>{
  assert.equal(catalog.has(cap.name),false)
  assert.equal(cap.effect,'read')
  assert.equal(cap.inputSchema.additionalProperties,false)
  catalog.set(cap.name,cap)
 }})
 const nodes=new Map(graph.tools.map(n=>[n.name,n]))
 const walk=(id,path=[])=>{
  assert(!path.includes(id),'cycle in the Build4Real graph')
  const node=nodes.get(id)
  assert(node,'missing node '+id)
  return node.toolbox?[node.toolbox]:node.tools.flatMap(k=>walk(k,[...path,id]))
 }
 const actual=walk(entry.front_man).sort()
 assert.deepEqual(actual,manifest.actions.agentTools.map(n=>'website_'+n).sort())
 assert.deepEqual(actual,Array.from(catalog.keys(),n=>'website_'+n).sort())
 assert.equal(actual.length,4)
 assert.deepEqual(entry.sample_queries,graph.metadata.sample_queries)
 assert.equal(entry.description,graph.metadata.description)
})
test('public referral guidance uses the same typed questions, without answers or account state',()=>{
 for(const [topic,question] of Object.entries(questions)){
  const result=readReferralExample({topic})
  assert.equal(result.sample,true)
  assert.equal(result.question,question)
  assert.deepEqual(Object.keys(result),['sample','topic','question','include','review'])
  result.include.length=0
  assert.equal(readReferralExample({topic}).include.length,3)
 }
 for(const invalid of [null,[],{topic:'testing',notes:'private'},{topic:'__proto__'},{topic:'unknown'},Object.create({topic:'testing'})])assert.throws(()=>readReferralExample(invalid))
})
test('project lead returns current sample criteria, excluding closed tasks and unknown fields',()=>{
 const task=tasks[0]
 const copy={...task}
 try{
  task.privateNote='outside the public brief'
  const result=readProjectBrief({id:task.id})
  assert(result.sample&&result.available)
  assert.equal(result.reviewer,task.reviewer)
  assert.equal(result.done,task.done)
  assert.equal(result.revision,task.revision)
  assert.deepEqual(Object.keys(result),['sample','available','id','project','title','skill','minutes','reviewer','brief','done','revision'])
  task.open=false
  assert.deepEqual(readProjectBrief({id:task.id}),{sample:true,available:false})
 }finally{delete task.privateNote;Object.assign(task,copy)}
 assert.equal(readProjectBrief({id:999999}).available,false)
 for(const bad of [null,{},[],{id:'1'},{id:1,owner:'person'},{id:0},{id:1.1},{id:NaN},{id:Infinity}])assert.throws(()=>readProjectBrief(bad))
})

import {AgentNetwork} from './runtime/kernel.js'
import {ActionRegistry} from './runtime/actions.js'
import {runContributionPlan} from './assets/contribution-plan.js'
function runtimeFixture(config=doc('./build4real.network.json'),modify=x=>x){
 const network=new AgentNetwork(config,'build4real')
 const base='https://build4real.example/'
 const manifest=doc('./agent-manifest.json')
 const actions=new ActionRegistry()
 registerActions({register:def=>actions.register({network:network.name,base},modify(def))})
 return {top:{network,base,manifest},actions}
}
const parameters=()=>({signal:new AbortController().signal,skill:'Python',minutes:90})
test('a key-free plan follows graph edges and passes the selected task to the project lead',async()=>{
 const events=[]
 const plan=await runContributionPlan(runtimeFixture(),{...parameters(),notify:e=>events.push(e)})
 assert.deepEqual(plan,{outcome:'ready',task:1,topic:'testing'})
 assert.deepEqual(events.map(e=>e.agent),['matcher','matcher','project_lead','project_lead','referral_guide','referral_guide'])
 assert.equal(events.filter(e=>e.phase==='completed').length,3)
 assert.equal((await runContributionPlan(runtimeFixture(),{...parameters(),skill:'React'})).topic,'ownership')
})
test('an empty shortlist stops delegation, and cancellation prevents the next call',async()=>{
 const visits=[]
 const stop=new AbortController()
 const result=await runContributionPlan(runtimeFixture(),{...parameters(),minutes:10,notify:e=>visits.push(e.agent)})
 assert.equal(result.outcome,'no-match')
 assert.deepEqual([...new Set(visits)],['matcher'])
 await assert.rejects(runContributionPlan(runtimeFixture(),{...parameters(),signal:stop.signal,pause:()=>stop.abort()}),{name:'AbortError'})
})
test('a new specialist name is resolved from the graph and unreachable or non-read capabilities are rejected',async()=>{
 const config=doc('./build4real.network.json')
 const front=config.tools.find(t=>t.name==='navigator')
 front.tools[front.tools.indexOf('matcher')]='contributor_scout'
 config.tools.find(t=>t.name==='matcher').name='contributor_scout'
 const events=[]
 await runContributionPlan(runtimeFixture(config),{...parameters(),notify:e=>events.push(e)})
 assert.equal(events[0].agent,'contributor_scout')
 const stripped=runtimeFixture()
 stripped.top.manifest.actions.agentTools=['read_directory']
 await assert.rejects(runContributionPlan(stripped,parameters()))
 await assert.rejects(runContributionPlan(runtimeFixture(undefined,def=>({...def,effect:'write'})),parameters()))
})
test('a stale revision prevents referral preparation',async()=>{
 const changed=runtimeFixture(undefined,def=>def.name==='read_project_brief'?{...def,execute:args=>({...def.execute(args),revision:1000})}:def)
 const result=await runContributionPlan(changed,parameters())
 assert.equal(result.outcome,'stale')
})

import {TraceBus} from './runtime/trace.js'
import {traceCalls} from './assets/mission-traces.js'
test('local planning shows only executed practice edges with no arguments or replies',async()=>{
 const engine=runtimeFixture()
 engine.trace=new TraceBus()
 await runContributionPlan(engine,parameters())
 const calls=traceCalls(engine.trace)
 assert.equal(calls.length,6)
 assert(calls.every(call=>call.demo&&call.status==='Completed'))
 assert.deepEqual(calls.map(c=>c.channel),['Tool call','Delegation','Tool call','Delegation','Tool call','Delegation'])
 assert(!JSON.stringify(engine.trace.events).includes('Python'))
 assert(!JSON.stringify(engine.trace.events).includes('Mira'))
 const miss=runtimeFixture()
 miss.trace=new TraceBus()
 await runContributionPlan(miss,{...parameters(),minutes:30})
 assert.equal(traceCalls(miss.trace).length,2)
})
