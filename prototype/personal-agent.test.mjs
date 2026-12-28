import test from 'node:test'
import assert from 'node:assert/strict'
import {activeTeams,intentFor,safeEvent} from './assets/agent-dialogue.js'
import {isProjectAgentNote,projectAgentNote} from './assets/project-agent.js'
import {recordedSteps} from './assets/mission-traces.js'
import {accumulateUsage,emptyUsage} from './assets/agent-view.js'

test('usage separates missing timing from zero and counts only reported provider tokens',()=>{
 const stats=emptyUsage()
 const end={kind:'model_call',phase:'end',status:'ok',durationMs:90,usage:{prompt_tokens:10,completion_tokens:2}}
 for(const override of [{mock:true},{phase:'start'},{kind:'agent'},{},
  {durationMs:0,status:'failed',usage:null},
  {durationMs:null,interrupted:true,usage:{prompt_tokens:-1,completion_tokens:2}}]){
  accumulateUsage(stats,{...end,...override})
 }
 assert.deepEqual(stats,{calls:3,failed:1,interrupted:1,reported:1,input:10,output:2,elapsed:90,timed:2})
})

test('public searches, saved preferences and follow-ups remain separate',()=>{
 for(const q of ['Find jobs for me','Which jobs match my skills?', 'my job picks'])assert.equal(intentFor(q).personal,true)
 assert.equal(intentFor('Remote React jobs').query,'remote react jobs')
 assert.equal(intentFor('Only remote','hybrid React jobs').query,'React jobs remote')
 assert.equal(intentFor('Why job 2?','React jobs').index,1)
 assert.equal(intentFor('More jobs','hybrid jobs').type,'more')
 assert.equal(intentFor('Who needs a reply?').type,'referrals')
 assert.equal(intentFor('My team tasks').type,'projects')
 assert.equal(intentFor('Job alerts').type,'schedule')
 assert.equal(intentFor('What did you do?').type,'log')
})
test('a command in chat only opens a review path',()=>{
 for(const q of ['Send the draft','Apply to that job','Approve this request','Post a project update','Share my answers with them']){
  assert.equal(intentFor(q,'Python').type,'review')
 }
})
test('agent records contain only recognized metadata',()=>{
 assert.equal(safeEvent('personal information'),null)
 assert.equal(safeEvent(['teamSend']),null)
 assert.equal(safeEvent('teamPreview','unknown'),null)
 assert.deepEqual(safeEvent('search','Completed','private text','private text',42),{key:'search',at:42,status:'Completed',count:null,duration:0})
 const events=recordedSteps([{at:new Date().toISOString(),name:'Personal agent · Checked job fit',detail:'Never copy a private query',duration:5,status:'Completed'}])
 assert.equal(events.length,1)
 assert.equal(events[0].channel,'Personal agent')
 assert.equal(JSON.stringify(events).includes('private query'),false)
})
test('team rooms require current membership and an accepted application',()=>{
 const active={stage:'active',mine:false,requests:[{state:'accepted'}]}
 const pending={...active,requests:[{state:'pending'}]}
 const projects=[active,pending,{...active,stage:'open'},{...active,requests:[]}]
 const expires=new Date(Date.now()+60000).toISOString()
 assert.deepEqual(activeTeams({projects,profile:{expires}}),[active])
 for(const profile of [null,{}, {expires:'bad'},{expires:'2000-01-01'}])assert.deepEqual(activeTeams({projects,profile}),[])
})
test('project replies answer only supported topics from shared fields',()=>{
 const p={stage:'active',sender:'Sam',partner:'Lin',task:'Label fields',done:'Test with keyboard',evidence:'Private note',reviewer:true}
 const note=projectAgentNote(p,'review')
 assert.ok(isProjectAgentNote(note))
 assert.ok(note.includes('Sam’s agent')&&note.includes('Lin’s agent')&&note.includes(p.done))
 assert.ok(!note.includes(p.evidence))
 assert.equal(projectAgentNote(p,'evidence'),'')
 assert.equal(projectAgentNote({...p,stage:'shipped'},'status'),'')
})
import {matchingOffers,incomingCounts} from './assets/referral-agents.js'
import {test as guideTest} from 'node:test'
import guideAssert from 'node:assert/strict'
guideTest('guide requires exact job, active permissions and a mutual conversation for notifications',()=>{
 const job={title:'Engineer',company:'Example',city:'Pune',url:'https://example.test/job'}
 const memory={skill:'Rust',years:2,interest:'Engineer'}
 const offer={id:'1',job:'Example · Engineer · Pune',available:true,source:job.url,until:'2099-01-01',minimum:1,skill:'Rust'}
 const snapshot={memory,offers:[offer]}
 guideAssert.equal(matchingOffers([job],snapshot).length,1)
 guideAssert.deepEqual(matchingOffers([{...job,title:'Lead'}],snapshot),[])
 guideAssert.deepEqual(matchingOffers([job],{...snapshot,restricted:true}),[])
 guideAssert.deepEqual(matchingOffers([job],{...snapshot,memory:{...memory,paused:true}}),[])
 const thread={mine:true,theirs:true,peer:'Example',id:'1',notes:[{mine:true},{mine:false}]}
 guideAssert.equal(incomingCounts({threads:[thread]}).get('1'),1)
 guideAssert.equal(incomingCounts({threads:[{...thread,mine:false}]}).size,0)
})
