// Peer-callable read-only website actions exposed through bridge/action-bridge.html.
// Never exposes account profiles, private notes, drafts, credentials or write/irreversible actions.
import {registerActions as registerSiteActions} from '../site-actions.js'

const CALLER_ORIGINS = ['*']

export function registerBridgeActions(actions){
 registerSiteActions({
  register(definition){
   if(definition.effect!=='read')return
   actions.register({
    ...definition,
    effect:'read',
    availability:'bridge',
    callerOrigins:CALLER_ORIGINS,
    slyData:{reads:[],writes:[]}
   })
  }
 })
}

export {registerBridgeActions as registerActions}
