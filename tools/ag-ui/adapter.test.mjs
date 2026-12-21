import test from 'node:test'
import assert from 'node:assert/strict'
import {runReferral} from '../../prototype/assets/ag-ui.js'
import {confirmReferral} from '../../prototype/assets/referral-stream.js'

test('browser bundle emits ordered AG-UI events and aggregate state only',async()=>{
 const events=[]
 const privateData={name:'Private candidate',answer:'Secret project note'}
 const state=await runReferral(async step=>{
  await step('Read offers',()=>({offers:2}))
  await step('Check eligibility',()=>({matches:Number(Boolean(privateData.answer))}))
 },event=>events.push(event))
 assert.deepEqual(state,{offers:2,matches:1})
 assert.deepEqual(events.map(e=>e.type),['RUN_STARTED','STEP_STARTED','STATE_SNAPSHOT','STEP_FINISHED','STEP_STARTED','STATE_SNAPSHOT','STEP_FINISHED','RUN_FINISHED'])
 assert.ok(events[0].runId)
 assert.equal(events[0].runId,events.at(-1).runId)
 assert.equal(events[0].threadId,events.at(-1).threadId)
 assert.doesNotMatch(JSON.stringify(events),/Private candidate|Secret project note/)
})
test('unknown fields and private exceptions never enter the event stream',async()=>{
 for(const fn of [()=>({project:'secret'}),()=>{throw Error('secret')},()=>({requests:-1})]){
  const events=[]
  await assert.rejects(runReferral(step=>step('Read offers',fn),e=>events.push(e)))
  assert.equal(events.at(-1).type,'RUN_ERROR')
  assert.doesNotMatch(JSON.stringify(events),/secret/)
 }
})
test('explicit submission executes once and preserves rejection',async()=>{
 let calls=0
 await assert.rejects(confirmReferral(async()=>{calls++;throw Error('Rejected')}),/Rejected/)
 assert.equal(calls,1)
 await confirmReferral(async()=>{calls++})
 assert.equal(calls,2)
})
test('subscriber failure after the operation does not repeat it',async()=>{
 let calls=0
 await assert.rejects(runReferral(step=>step('Save decision',()=>{calls++;return {saved:1}}),e=>{
  if(e.type==='STEP_FINISHED')throw Error('Interrupted subscriber')
 }))
 assert.equal(calls,1)
})
