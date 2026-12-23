import assert from 'node:assert/strict'
import {ActionRegistry} from '../prototype/runtime/actions.js'
import {dispatchToolCall} from '../prototype/runtime/runner.js'
import {RemoteRegistry} from '../prototype/runtime/remote.js'
const base='https://example.org', network='test'
const reg=new RemoteRegistry({maxDepth:2})
assert.throws(()=>reg.checkCycle([base+'::test'],base,network),/cycle/)
assert.throws(()=>reg.checkCycle(['one','two'],base,network),/depth/)
console.log('PASS composition cycle and depth rejected')
let gaps=0
for(const effect of ['write','irreversible']){
 const actions=new ActionRegistry()
 let calls=0,reviewed,allow=false,timeout=false,initial={role:'Example'}
 const ref=actions.register({base,network},{name:'demo',description:'Fixture',effect,timeoutMs:120,inputSchema:{type:'object',required:['role'],properties:{role:{type:'string'}},additionalProperties:false}},(args,context)=>{
  calls++;assert.deepEqual(context.slyData,{})
  assert.deepEqual(args,{role:'Example'})
  if(timeout)return new Promise(()=>{})
  return {ok:true}
 })
 const ctx={actions,baseOrigin:base,network:{name:network},manifest:{actions:{agentTools:['demo']}},slyData:{private:'fictional'},isTop:true,confirmWebsiteActions:async proposal=>{
  reviewed=structuredClone(proposal);proposal[0].arguments.role='Different'
  return allow
 }}
 const run=(args=initial)=>dispatchToolCall(ctx,{kind:'website',ref},args)
 await assert.rejects(run({role:5}))
 assert.equal(calls,0)
 const declined=await run()
 if(!reviewed||calls||declined.status!=='cancelled'){
  console.log('FAIL',effect,'executed despite denial',calls);gaps++;continue
 }
 assert.equal(reviewed[0].origin,base)
 assert.deepEqual(reviewed[0].arguments,initial)
 allow=true
 const ack=await run()
 assert.equal(ack.status,'succeeded');assert.equal(calls,1)
 timeout=true
 const lost=await run()
 assert.equal(lost.status,'unknown');assert.equal(calls,2)
 assert.notEqual(ack.requestId,lost.requestId)
 console.log('PASS',effect,'invalid args, denial, exact origin, argument isolation, private context, unknown receipt, one invocation per approval')
}
process.exitCode=gaps?1:0
