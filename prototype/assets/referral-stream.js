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
