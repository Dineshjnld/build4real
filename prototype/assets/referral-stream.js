// AG-UI is loaded on demand. Only event metadata and aggregate counts leave
// this module. All user data stays in existing capability callbacks.
export async function runExchange(work,progress=()=>{}){
 const {runReferral}=await import('./ag-ui.js')
 const start=performance.now()
 let stepStart=start,stepName='Referral agent'
 const timings=[]
 const state=await runReferral(work,event=>{
  switch(event.type){
   case 'STEP_STARTED':
    stepStart=performance.now();stepName=event.stepName
    progress(stepName+'…')
    break
   case 'STEP_FINISHED':
   case 'RUN_ERROR':{
    const duration=performance.now()-stepStart
    const status=event.type==='RUN_ERROR'?'Failed':'Completed'
    timings.push({name:stepName,duration,status})
    window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name:stepName,status,duration,detail:'AG-UI · Referral agent'}}))
    break
   }
  }
 })
 return {state,timings}
}

// An explicit form submission remains the only authority for this operation.
// Never retry writes if the event subscriber fails after the server succeeds.
export async function confirmReferral(save){
 let saved=false,reason
 try{
  await runExchange(step=>step('Save decision',async()=>{
   try{await save();saved=true;return {saved:1}}
   catch(error){reason=error;throw error}
  }))
 }catch{
  if(!saved)throw reason||Error('Could not confirm the decision. Check the request before trying again.')
 }
}
// Keep only pending delivery identifiers. Never store message text or a
// fingerprint of a private draft. A reload must still require confirmation.
const pendingKey='b4r.pending-referral-notes'
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const pending=new Map()
const lifetime=30*60*1000
function savePending(){
 for(const [thread,item] of pending){
  if(item.until<=Date.now()||pending.size>16)pending.delete(thread)
 }
 try{
  if(pending.size)sessionStorage.setItem(pendingKey,JSON.stringify([...pending]))
  else sessionStorage.removeItem(pendingKey)
 }catch{}
}
try{
 const saved=JSON.parse(sessionStorage.getItem(pendingKey)||'[]')
 if(Array.isArray(saved))for(const row of saved.slice(-16)){
  if(!Array.isArray(row))continue
  const [thread,item]=row
  if(uuid.test(thread)&&uuid.test(item?.id)&&Number.isSafeInteger(item.until)&&item.until<=Date.now()+lifetime)
   pending.set(thread,{id:item.id,until:item.until})
 }
}catch{}
savePending()
globalThis.addEventListener?.('b4r:clear-drafts',()=>{pending.clear();savePending()})
export function pendingNote(thread){
 const item=pending.get(thread)
 if(item?.until>Date.now())return item.id
 if(item){pending.delete(thread);savePending()}
}
export function rememberNote(thread,id){
 if(!uuid.test(thread)||!uuid.test(id))return
 pending.delete(thread)
 pending.set(thread,{id,until:Date.now()+lifetime})
 savePending()
}
export function finishNote(thread,id){
 if(pending.get(thread)?.id===id){pending.delete(thread);savePending()}
}
