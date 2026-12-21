import { AbstractAgent } from '@ag-ui/client'
import { EventType } from '@ag-ui/core'
import { Observable } from 'rxjs'

// One agent per invocation. Private inputs and capability results stay in the
// caller's closure. Only fixed labels and nonnegative counts enter AG-UI.
const steps = new Set(['Refresh openings','Read offers','Check eligibility','Match profiles','Screen candidates','Load requests','Check permissions','Save decision','Load conversations','Prepare answer'])
const fields = new Set(['openings','offers','matches','requests','conversations','drafts','reviews','saved'])
function counts(value) {
  const result = {}
  for (const [key, n] of Object.entries(value ?? {})) {
    if (!fields.has(key) || !Number.isSafeInteger(n) || n < 0) throw Error('Invalid referral metric')
    result[key] = n
  }
  return result
}
class ReferralAgent extends AbstractAgent {
  constructor(work) {
    super({agentId:'build4real-referrals', initialState:{}})
    this.work = work
  }
  run({threadId,runId}) {
    return new Observable(observer => {
      const emit=(type, props={})=>observer.next({type,timestamp:Date.now(),...props})
      const state={}
      async function step(stepName, execute) {
        if (!steps.has(stepName) || observer.closed) throw Error('Step unavailable')
        emit(EventType.STEP_STARTED,{stepName})
        const result=counts(await execute())
        Object.assign(state,result)
        emit(EventType.STATE_SNAPSHOT,{snapshot:{...state}})
        emit(EventType.STEP_FINISHED,{stepName})
      }
      emit(EventType.RUN_STARTED,{threadId,runId})
      Promise.resolve().then(()=>this.work(step)).then(()=>{
        emit(EventType.RUN_FINISHED,{threadId,runId})
        observer.complete()
      },()=>{
        emit(EventType.RUN_ERROR,{message:'Referral action unavailable',code:'REFERRAL_FAILED'})
        observer.complete()
      })
    })
  }
}
export async function runReferral(work, receive=()=>{}) {
  const agent=new ReferralAgent(work)
  let failure=false
  await agent.runAgent({}, {onEvent({event}){
    if(event.type===EventType.RUN_ERROR)failure=true
    try{ receive(event) }catch{ failure=true }
  }})
  if(failure)throw Error('Referral action unavailable')
  return agent.state
}
