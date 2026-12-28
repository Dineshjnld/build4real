import test from 'node:test'
import assert from 'node:assert/strict'
import {scanOpportunities} from './assets/city-scout.js'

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
