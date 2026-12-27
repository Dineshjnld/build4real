import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readProjectBrief,readReferralExample,confirmSampleCommitment,registerActions} from './site-actions.js'
import {tasks} from './board.js'
import {questions} from './assets/referral-agents.js'

const doc=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'))
test('all five website actions are reachable, declared and registered with correct effects',()=>{
 const manifest=doc('./agent-manifest.json')
 const [entry]=manifest.networks
 const graph=doc(entry.hocon)
 const catalog=new Map()
 registerActions({register:cap=>{
  assert.equal(catalog.has(cap.name),false)
  if(cap.name==='confirm_sample_commitment'){
   assert.equal(cap.effect,'irreversible')
   assert.equal(cap.availability,'local-only')
  }else{
   assert.equal(cap.effect,'read')
  }
  assert.equal(cap.inputSchema.additionalProperties,false)
  catalog.set(cap.name,cap)
 }})
 const links=doc('./links.json')
 const linkSlots=new Set(Object.keys(links.networks?.[entry.name]||{}))
 const nodes=new Map(graph.tools.map(n=>[n.name,n]))
 const walk=(id,path=[])=>{
  assert(!path.includes(id),'cycle in the Build4Real graph')
  const node=nodes.get(id)
  if(!node&&linkSlots.has(id))return []
  assert(node,'missing node '+id)
  return node.toolbox?[node.toolbox]:node.tools.flatMap(k=>walk(k,[...path,id]))
 }
 const actual=walk(entry.front_man).sort()
 assert.deepEqual(actual,manifest.actions.agentTools.map(n=>'website_'+n).sort())
 assert.deepEqual(actual,Array.from(catalog.keys(),n=>'website_'+n).sort())
 assert.equal(actual.length,5)
 assert.equal(nodes.get('navigator').tools.includes('hackathon_board'),false)
 assert.equal(nodes.get('directory_scout').tools.includes('hackathon_board'),true)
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

import {AgentNetwork,allowedDownstreamSly,filterSlyData} from './runtime/kernel.js'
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
import {traceCalls,networkBranches,networkNodes} from './assets/mission-traces.js'
import {indexedRoles} from './assets/referral-agents.js'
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

import {registerActions as registerBridgeActions} from './bridge/bridge-actions.js'
test('peer action bridge exposes only the four read-only actions via ActionRegistry',()=>{
 const bridgeManifest=doc('./bridge/agent-manifest.json')
 assert.equal(bridgeManifest.actions?.module,'./bridge-actions.js')
 const registry=new ActionRegistry()
 const scope={base:'https://build4real.example/',network:'build4real'}
 registerBridgeActions({register:def=>registry.register(scope,def)})
 const exposed=[...registry.entries.values()]
 assert.equal(exposed.length,4)
 assert.deepEqual(exposed.map(d=>d.name).sort(),['read_directory','read_open_tasks','read_project_brief','read_referral_example'])
 for(const def of exposed){
  assert.equal(def.effect,'read')
  assert.equal(def.availability,'bridge')
  assert(Array.isArray(def.callerOrigins)&&def.callerOrigins.includes('*'))
  assert.equal(def.inputSchema.additionalProperties,false)
 }
})
test('sly_data allow rules forward only approved context fields and upstream receipt keys',()=>{
 const graph=doc('./build4real.network.json')
 const nav=graph.tools.find(t=>t.name==='navigator')
 const allowed=allowedDownstreamSly(nav)
 assert.deepEqual(allowed,['approved_skill_tag','approved_city','approved_topic'])
 assert.deepEqual(nav.allow?.to_upstream?.sly_data,['referral_receipt_code','verified_evidence_digest'])
 const filtered=filterSlyData({
  approved_skill_tag:'Python',
  approved_city:'Hyderabad',
  approved_topic:'testing',
  raw_resume:'SECRET',
  private_notes:'SECRET',
  email:'secret@example.com',
  phone:'+910000000000'
 },allowed)
 assert.deepEqual(filtered,{approved_skill_tag:'Python',approved_city:'Hyderabad',approved_topic:'testing'})
})
test('confirmSampleCommitment validates inputs and confirms open sample tasks locally with SHA-256 receipt',async()=>{
 const ok=await confirmSampleCommitment({kind:'open_source_task',id:1,note:'Ready to add midnight date tests'})
 assert.equal(ok.sample,true)
 assert.equal(ok.confirmed,true)
 assert.equal(ok.kind,'open_source_task')
 assert.equal(ok.id,1)
 assert.match(ok.receiptCode,/^B4R-[0-9A-F]{12}$/)
 assert.match(ok.evidenceDigest,/^sha256:[0-9a-f]{64}$/)
 assert.deepEqual(ok.sly_data,{referral_receipt_code:ok.receiptCode,verified_evidence_digest:ok.evidenceDigest})
 const missing=await confirmSampleCommitment({kind:'open_source_task',id:999999,note:'Trying a missing task ID'})
 assert.deepEqual(missing,{sample:true,confirmed:false,reason:'Task unavailable'})
 for(const bad of [null,{}, {kind:'delete',id:1,note:'bad kind'}, {kind:'referral_intro',id:0,note:'bad id'}, {kind:'referral_intro',id:1,note:'no'}, {kind:'referral_intro',id:1,note:'valid note',extra:true}])
  await assert.rejects(()=>confirmSampleCommitment(bad))
})
test('mission topology resolves all 11 nodes including confirmation gate and federated peer',()=>{
 const graph=doc('./build4real.network.json')
 const branches=networkBranches(graph.tools)
 const ids=['navigator',...branches.flatMap(([s,tools])=>[s,...tools])]
 assert.equal(ids.length,11)
 assert.equal(new Set(ids).size,11)
 assert(ids.includes('website_confirm_sample_commitment'))
 assert(ids.includes('hackathon_board'))
 for(const id of ids)assert(networkNodes.has(id),'missing networkNode '+id)
})
test('14-day graceful freshness retains 5-day-old board jobs while still filtering expired deadlines',()=>{
 const now=Date.now()
 const fiveDaysAgo=new Date(now-5*86400000).toISOString()
 const twentyDaysAgo=new Date(now-20*86400000).toISOString()
 const past=new Date(now-3600000).toISOString()
 const future=new Date(now+3600000).toISOString()
 const rows=[
  {id:'stripe-1',board:'https://stripe.com/jobs/search',url:'https://stripe.com/jobs/search?gh_jid=1',checked:fiveDaysAgo,deadline:future},
  {id:'stripe-2',board:'https://stripe.com/jobs/search',url:'https://stripe.com/jobs/search?gh_jid=2',checked:fiveDaysAgo,deadline:past},
  {id:'stripe-3',board:'https://stripe.com/jobs/search',url:'https://stripe.com/jobs/search?gh_jid=3',checked:twentyDaysAgo,deadline:future}
 ]
 const kept=indexedRoles(rows,now)
 assert.deepEqual(kept.map(r=>r.id),['stripe-1'])
})
test('open-web discovery files and nsdeploy imports are valid and synced',()=>{
 const manifest=doc('./agent-manifest.json')
 const nsdeploy=doc('./.well-known/nsdeploy.json')
 assert.deepEqual(nsdeploy.imports,manifest.linking.imports)
 const card=doc('./.well-known/agent-card.json')
 const alias=doc('./.well-known/agent.json')
 assert.deepEqual(card,alias)
 assert.equal(card.protocolVersion,'1.0.1')
 assert.equal(card.url,'https://build4real.onrender.com/')
 const mcp=doc('./.well-known/mcp/server-card.json')
 assert.equal(mcp.sep,'SEP-2127')
 const catalog=doc('./.well-known/ai-catalog.json')
 assert.equal(catalog.schema,'nanda-ai-catalog/v1')
 const gov=doc('./assets/gov-challenges.json')
 assert(Array.isArray(gov.challenges)&&gov.challenges.length>=4)
 assert(gov.challenges.every(c=>typeof c.url==='string'&&c.url.startsWith('https://')))
})
