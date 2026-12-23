import test from 'node:test'
import assert from 'node:assert/strict'
import {startAgentRun} from './assets/agent-run.js'
import {buildExplorer} from './assets/explore-search.js'
import {sampleIntroduction} from './assets/referral-demo.js'

async function drive(options,decision){
 const events=[]
 const run=startAgentRun({
  reducedMotion:true,...options,
  onEvent(event){
   events.push(event)
   if(event.phase==='review')run.decide(decision)
  }
 })
 const last=await run.done
 assert.equal(last,events.at(-1))
 assert.ok(events.every((event,i)=>event.step===i+1&&event.elapsed>=0))
 return {events,last}
}

const job={
 kind:'jobs',title:'Data analyst',company:'Field',city:'Hyderabad',tags:['Python','SQL'],
 years:[0,2],mode:'Remote',url:'https://example.org/jobs',source:'Employer website',
 checked:new Date().toISOString(),until:Date.now()+3600000
}
test('job search uses the same ranked catalog and returns public fields only',async()=>{
 const catalog=buildExplorer({rows:[{...job,internal:'excluded'}],terms:{py:'Python'}})
 let sent
 const {events,last}=await drive({scenario:'jobs',query:'remote py jobs',name:'Secret Alias',search:(request,signal)=>{
  sent=request
  assert.equal(signal.aborted,false)
  return catalog.search(request)
 }})
 assert.deepEqual(sent,{kind:'jobs',q:'remote py jobs',sort:'relevance',offset:0})
 assert.equal(last.phase,'completed')
 assert.equal(last.result.count,1)
 assert.equal(last.result.jobs[0].title,job.title)
 assert.equal(last.result.jobs[0].url,job.url)
 assert.ok(last.result.jobs[0].why.length)
 assert.doesNotMatch(JSON.stringify(events),/internal|Secret Alias/)
 assert.deepEqual(events.map(x=>x.to),['scout','owner','owner'])
})

test('zero matches and expired listings provide a clear next step',async()=>{
 const search=()=>({counts:{jobs:3},items:[{...job,until:0},{...job,checked:'invalid'},{...job,url:'javascript:alert(1)'}],suggestion:'React',partial:true})
 const {last}=await drive({scenario:'jobs',search})
 assert.equal(last.result.count,0)
 assert.deepEqual(last.result.jobs,[])
 assert.equal(last.result.partial,true)
 assert.match(last.message,/React/)
})
test('no internal error or private query escapes in a failed run',async()=>{
 const {last,events}=await drive({scenario:'jobs',query:'private',search:()=>{throw Error('internal failure')}})
 assert.equal(last.phase,'failed')
 assert.doesNotMatch(JSON.stringify(events),/private|internal failure/)
})

test('sample referral answers come from one matching note and require a review',async()=>{
 const pair=await sampleIntroduction(0)
 const {events,last}=await drive({scenario:'referral'},true)
 assert.equal(events[2].message,pair.messages[1][1])
 assert.deepEqual(events.map(e=>e.phase),['running','running','running','review','completed'])
 assert.equal(events[3].preview,pair.answer)
 assert.equal(last.result.offer.name,pair.offer.name)
 assert.equal(last.result.answer,events[3].preview)
 assert.equal(last.message,events[3].preview)
 assert.equal(JSON.stringify(events.slice(0,3)).includes(pair.answer),false)
 assert.ok(!events[3].result.answer)
})
test('decline and missing evidence both prevent a simulated reply',async()=>{
 for(const scenario of ['referral','project']){
  const {events,last}=await drive({scenario},false)
  assert.equal(last.phase,'declined')
  assert.equal(last.result.answer,undefined)
  assert.equal(JSON.stringify(last).includes(events.at(-2).preview),false)
 }
 const {events,last}=await drive({scenario:'referral',sample:9})
 assert.equal(last.phase,'failed')
 assert.equal(last.title,'Missing evidence')
 assert.ok(events.every(e=>e.preview===undefined&&e.result?.answer===undefined))
})
test('project plan uses the task, reviewer and criteria from one sample',async()=>{
 for(const [query,skill,fallback] of [['react.js','React',false],['Rust','Rust',false],['','Python',false],['COBOL','Python',true]]){
  const {events,last}=await drive({scenario:'project',query},true)
  const {project,answer}=last.result
  assert.equal(last.result.fallback,fallback)
  assert.equal(project.skill,skill)
  assert.ok(project.owner&&project.minutes&&answer.includes(project.done)&&answer.includes(project.task))
  assert.equal(answer,events.at(-2).preview)
  assert.equal(events[2].from,'reviewer')
 }
})
test('only one literal decision for the current run is accepted',async()=>{
 const decisions=[]
 const run=startAgentRun({scenario:'project',reducedMotion:true,onEvent(e){
  if(e.phase==='review')decisions.push(run.decide('yes'),run.decide(true),run.decide(false))
 }})
 assert.equal(run.decide(true),false)
 assert.equal((await run.done).phase,'completed')
 assert.deepEqual(decisions,[false,true,false])
 assert.equal(run.decide(true),false)
})
test('cancelling an active review invalidates all decisions',async()=>{
 const events=[]
 const controller=new AbortController()
 const run=startAgentRun({scenario:'referral',reducedMotion:true,signal:controller.signal,onEvent(e){
  events.push(e)
  if(e.phase==='review')controller.abort()
 }})
 assert.equal((await run.done).phase,'cancelled')
 assert.equal(run.decide(true),false)
 assert.ok(events.every(e=>!e.result?.answer))
 assert.equal(events.filter(e=>e.phase==='cancelled').length,1)
})
test('cancellation aborts search and ignores late results',async()=>{
 let signal,release
 const events=[]
 const run=startAgentRun({scenario:'jobs',reducedMotion:true,onEvent:e=>events.push(e),search:(_,s)=>{
  signal=s
  queueMicrotask(()=>run.cancel())
  return new Promise(resolve=>{release=resolve})
 }})
 assert.equal((await run.done).phase,'cancelled')
 assert.ok(signal.aborted)
 release({items:[job],counts:{jobs:1}})
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(events.map(e=>e.phase),['running','cancelled'])
})
test('abort before start and interruption during animated movement never start a search',async()=>{
 for(const preAborted of [true,false]){
  const controller=new AbortController()
  if(preAborted)controller.abort()
  let calls=0
  const run=startAgentRun({scenario:'jobs',signal:controller.signal,reducedMotion:false,
   search:()=>{calls++},onEvent:e=>{if(e.phase==='running')queueMicrotask(()=>controller.abort())}})
  assert.equal((await run.done).phase,'cancelled')
  assert.equal(calls,0)
 }
})
