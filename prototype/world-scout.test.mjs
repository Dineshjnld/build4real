import test from 'node:test'
import assert from 'node:assert/strict'
import {scanOpportunities} from './assets/city-scout.js'
import {spaceWalkers} from './assets/walker-spacing.js'
import {traffic} from './assets/hyd-traffic.js'
import {Group} from './assets/three.module.min.js'
import {loadJobsSnapshot} from './site-actions.js'

test('Concurrent jobs readers share a request and failed snapshots can be retried',async t=>{
 let calls=0,now=1000
 t.mock.method(Date,'now',()=>now)
 t.mock.method(globalThis,'fetch',async path=>{
  assert.equal(path,'/assets/jobs.json')
  calls++
  if(calls===1)return new Response(null,{status:503})
  return Response.json({jobs:[],boards:[],revision:calls})
 })
 const first=loadJobsSnapshot()
 assert.equal(loadJobsSnapshot(),first)
 await assert.rejects(first,/Listings unavailable/)
 const recovered=await loadJobsSnapshot()
 assert.equal(recovered.revision,2)
 assert.equal(await loadJobsSnapshot(),recovered)
 now+=15000
 assert.equal((await loadJobsSnapshot()).revision,3)
})

test('Paused traffic avoids buffer uploads and resumes through route loops',t=>{
 const saved=globalThis.maplibregl
 globalThis.maplibregl={MercatorCoordinate:{fromLngLat:point=>point}}
 t.after(()=>{globalThis.maplibregl=saved})
 const group=new Group()
 const geometry={type:'LineString',coordinates:[[0,0],[0,0],[0,30],[15,40],[55,40]]}
 const map={querySourceFeatures:()=>[{properties:{class:'primary'},geometry}]}
 traffic(map,'roads',point=>point,group)
 const {drive}=group.userData
 const buffer=group.children[0].instanceMatrix
 const start=drive(0)
 const version=buffer.version
 for(let frame=0;frame<120;frame++)assert.equal(drive(0),start)
 assert.equal(buffer.version,version)
 for(let frame=0;frame<500;frame++)drive(.15)
 assert.equal(buffer.version,version+500)
 assert.ok(buffer.array.every(Number.isFinite))
})

test('Opposing walkers pass and return to their routes without displacing the scout',()=>{
 const previous=[]
 let last
 for(let frame=0;frame<=400;frame++){
  const points=[{x:0,y:0},{x:120-frame,y:0},{x:frame-120,y:0}]
  const placed=spaceWalkers(points,previous,16)
  assert.deepEqual(placed[0],points[0])
  for(let i=1;i<placed.length;i++){
   for(let j=0;j<i;j++){
    assert.ok(Math.hypot((placed[i].x-placed[j].x)/38,(placed[i].y-placed[j].y)/70)>=.998)
   }
   if(last)assert.ok(Math.hypot(placed[i].x-last[i].x,placed[i].y-last[i].y)<12)
   if(frame===400)assert.ok(Math.hypot(placed[i].x-points[i].x,placed[i].y-points[i].y)<.01)
  }
  last=placed
 }
})

const memory={skill:'Flutter',years:2,interest:'Developer',tools:{jobs:true,referrals:true,drafts:true}}
const offer={job:'Example · Developer · Pune',available:true,skill:'Flutter',minimum:1,maximum:3}
const state={projects:[],referrals:{memory,offers:[offer]}}
test('Referral scout respects permissions, restrictions, duplicates and range',()=>{
 const run=extra=>scanOpportunities({...state,referrals:{...state.referrals,...extra}},[],[]).matches
 assert.deepEqual(run({}),[offer])
 for(const extra of [{restricted:true},{memory:{...memory,paused:true}},{memory:{...memory,tools:{referrals:false}}},{memory:{...memory,interest:'Architect'}}])assert.deepEqual(run(extra),[])
 for(const extra of [{mine:true},{available:false},{maximum:1},{minimum:3},{source:'https://example.org',until:'2020-01-01'}])assert.deepEqual(run({offers:[{...offer,...extra}]}),[])
 assert.deepEqual(run({offers:[{...offer,id:'seen'}],threads:[{offer:'seen'}]}),[])
})
test('Jobs require known experience and an enabled skill',()=>{
 const role={role:'Developer',skills:['Flutter'],years:[1,3]}
 const jobs=scanOpportunities(state,[role,{...role,years:null},{...role,cached:true},{...role,years:[3,5]}],[]).jobs
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].r,role)
})
test('Event owner must be accepting teammates for the named event and matching skill',()=>{
 const event={name:'Open Mobile Challenge',category:'Competition'}
 const team={name:'Team for '+event.name,requests:[],skill:'Flutter',stage:'open'}
 const run=extra=>scanOpportunities({...state,projects:[{...team,...extra}]},[],[event]).contests[0].team
 assert.deepEqual(run({}),team)
 for(const extra of [{mine:true},{stage:'paused'},{skill:'Excel'},{requests:[{}]},{name:'Unrelated contest'}])assert.equal(run(extra),undefined)
})

import {nextTurn} from './assets/city-meetings.js'
test('No timing exchange until both browsers report arrival',()=>{
 assert.deepEqual(nextTurn({ready:false,host:false},48),{})
 assert.deepEqual(nextTurn({ready:false,host:true,bid:12},48),{})
 assert.deepEqual(nextTurn({ready:true,host:true},48),{})
})
test('The applicant proposes, the host counters and only compatible windows pass',()=>{
 const state={ready:true,host:false}
 assert.deepEqual(nextTurn(state,72),{hours:24})
 state.bid=24
 assert.deepEqual(nextTurn({...state,host:true},48),{bid:24,hours:48})
 state.counter=48
 assert.deepEqual(nextTurn(state,72),{counter:48,accept:true})
 assert.deepEqual(nextTurn(state,24),{counter:48,accept:false})
 assert.deepEqual(nextTurn({...state,decision:false},72),{})
})

import {negotiate} from './assets/city-meetings.js'
test('A provider can require screening and a candidate can decline it',()=>{
 const item={kind:'referral'}
 const state={host:true,ready:true,topic:'testing',bid:24,proposal:'introduction'}
 const reply=negotiate(state,48,item,'review')
 assert.equal(reply.term,'screening')
 const offer={...state,host:false,counter:48,response:reply.term}
 assert.equal(negotiate(offer,72,item,'direct').accept,false)
 assert.equal(negotiate(offer,72,item,'screen').accept,true)
 assert.equal(negotiate({...state,topic:null},24,item,'review').term,'introduction')
})
test('The host and applicant negotiate a responsibility within the task budget',()=>{
 const guest={ready:true,host:false,independent:false}
 const item={kind:'team',minutes:90}
 assert.equal(negotiate(guest,48,item,'flex').term,'pair')
 assert.equal(negotiate({...guest,independent:true},48,item,'flex').term,'owner')
 const request={ready:true,host:true,proposal:'pair',bid:24}
 assert.equal(negotiate(request,48,item,'owner').term,'decline')
 assert.equal(negotiate({...request,proposal:'owner'},48,item,'pair').term,'pair')
 const paired={...guest,bid:24,counter:48,response:'pair'}
 assert.equal(negotiate(paired,72,item,'flex').accept,true)
 assert.equal(negotiate(paired,72,item,'owner').accept,false)
 assert.equal(negotiate(paired,72,{...item,minutes:3000},'flex').accept,false)
 assert.equal(negotiate(paired,72,{...item,deadline:'2025-01-01'},'flex',Date.UTC(2026,0,1)).accept,false)
 assert.equal(negotiate({...paired,response:'owner'},72,item,'flex').accept,false)
})

import {offices,officeFor,approach} from './assets/hyderabad.js'
test('Only exact Hyderabad employer matches have office pins',()=>{
 for(const office of offices){
  const label=office.company+' · Engineer · Hyderabad'
  assert.equal(officeFor({city:'Hyderabad',label}),office)
  assert.ok(!officeFor({city:'Pune',label}))
  assert.ok(!officeFor({city:'Hyderabad',label:'Other '+label}))
 }
})
test('Road approach follows connected geometry and skips isolated nodes',()=>{
 const nodes=[0,10,50,110,150].map(x=>({pt:{x,dist:q=>Math.abs(x-q.x)},edges:new Set()}))
 for(let i=1;i<4;i++){nodes[i].edges.add(nodes[i+1]);nodes[i+1].edges.add(nodes[i])}
 const route=approach(nodes,p=>p.x,100)
 assert.equal(route.gap,10)
 assert.deepEqual(route.map(n=>n.pt.x),[110,50,10])
 assert.equal(route.at(-1).length,100)
 assert.equal(approach(nodes,()=>180,100),undefined)
})

import {infer} from './assets/fit-model.js'
import {exactOffer} from './assets/city-scout.js'
test('In-browser title model learns tag associations without guessing unseen words',()=>{
 const rows=Array.from({length:8},(_,i)=>i%2?
  {role:'Mobile app engineer',skills:['Flutter']}:{role:'Financial reporting analyst',skills:['Excel']})
 const [a,b,c]=infer(rows,['Flutter'],['Mobile engineer','Financial analyst','Unknown'])
 assert.ok(a>0&&b<0)
 assert.equal(c,0)
})
test('Company name alone never establishes a referral for a vacancy',()=>{
 const job={company:'C',role:'Developer',city:'Pune',url:'https://example.org/jobs/1'}
 const eligible={available:true,job:'C · Developer · Pune',source:job.url}
 assert.equal(exactOffer(job,[eligible]),eligible)
 for(const extra of [{source:job.url+'2'},{available:false},{job:'C · Developer · Delhi'}])
  assert.equal(exactOffer(job,[{...eligible,...extra}]),undefined)
})
test('Team matching filters closed events, late tasks, disabled skills and future outreach',()=>{
 const event={name:'Mobile Challenge',category:'Hackathon',deadline:new Date(Date.now()+3600000).toISOString()}
 const team={name:'Team for '+event.name,requests:[],skill:'Flutter',stage:'open',minutes:30}
 const projects=[{...team,minutes:90},{...team,minutes:45},team]
 const {contests}=scanOpportunities({...state,projects},[],[event,{...event,deadline:'2001-01-01'},{...event,opens:new Date(Date.now()+1800000).toISOString()}])
 assert.equal(contests.length,2)
 assert.equal(contests[0].team,team)
 assert.equal(contests[0].candidates.length,2)
 assert.equal(contests[1].team,undefined)
})
import {decision,verified} from './assets/decision.js'
test('review bonus requires a live listing and current attestation',()=>{
 const until='2031-01-01',now=Date.parse('2030-01-01')
 const current={available:true,source:'https://example.org',until,verifiedUntil:until}
 assert.equal(verified(current,now),true)
 for(const changes of [{source:null},{available:false},{verifiedUntil:null},{until:'2029-12-01'}])
  assert.equal(verified({...current,...changes},now),false)
 assert.equal(decision({rank:1},null,0).score,65)
})
