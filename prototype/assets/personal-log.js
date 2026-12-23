import {agentActions,safeEvent} from './agent-dialogue.js'
import {logRun} from './lab.js'

const storage='b4r.personal.events.v1'
let owner,events=[]
export function clearPersonalLog(){
 events=[]
 try{sessionStorage.removeItem(storage)}catch{}
}
export function setLogOwner(profile){
 const scope=profile?.expires||'guest'
 if(scope===owner)return
 if(owner!==undefined)clearPersonalLog()
 owner=scope
 try{
  const saved=JSON.parse(sessionStorage.getItem(storage))
  if(saved?.owner===owner&&Array.isArray(saved.events)){
   events=saved.events.slice(0,80).map(r=>safeEvent(r?.key,r?.status,r?.count,r?.duration,r?.at)).filter(Boolean)
  }else clearPersonalLog()
 }catch{clearPersonalLog()}
}
window.addEventListener('b4r:clear-drafts',()=>{clearPersonalLog();owner=undefined})
export function record(key,status='Completed',count,duration){
 const row=safeEvent(key,status,count,duration)
 if(!row||!owner||owner!=='guest'&&Date.parse(owner)<=Date.now())return
 events.unshift(row)
 events.length=Math.min(events.length,80)
 try{sessionStorage.setItem(storage,JSON.stringify({owner,events}))}catch{}
 const [category,label]=agentActions[key]
 logRun({name:(category==='Demo'?'Demo · ':'Personal agent · ')+label,status,duration:row.duration,
  detail:category+(row.count==null?'':' · '+row.count+' results')})
}
window.addEventListener('b4r:personal-agent',({detail})=>{
 if(detail?.kind!=='project')return
 if(detail.action==='Project question')record('teamPreview','Needs review')
 if(detail.action==='Project exchange')record('teamSend',detail.status==='Shared'?'Completed':'Failed')
})
window.addEventListener('b4r:action-saved',event=>{
 const op=event.detail?.op
 if(['approve_referral','request_referral','offer_referral','respond_screening','revoke_answer','referral_note','agent_memory','edit_profile','save_schedule'].includes(op))record(op)
})
// Private, session-authorized snapshots are re-read on refresh. Never copy their content to telemetry.
export function historyFor(data){
 const history=events.map(e=>{
  const [category,label]=agentActions[e.key]
  return {...e,category,label,source:'This tab'}
 })
 const add=(stamp,category,label,status,href,extra={})=>{
  const at=Date.parse(stamp)
  if(Number.isFinite(at))history.push({at,category,label,status,href,source:'Workspace',...extra})
 }
 const {threads=[],offers=[],schedules={}}=data.referrals||{}
 for(const t of threads){
  if(t.removed)continue
  const question=offers.some(o=>o.id===t.offer&&o.topic)
  add(t.created,'Referrals',question?'Screening question '+(t.provider?'sent':'received'):'Introduction '+(t.provider?'received':'requested'),
   question&&!t.decision?'Waiting':'Recorded','#messages/referrals')
  if(t.decision)add(t.answeredAt,'Referrals',t.decision==='share'?'Approved answer '+(t.provider?'received':'shared'):t.decision==='withdrawn'?'Answer withdrawn':'Question skipped','Recorded','#messages/referrals')
 }
 for(const tool of ['jobs','referrals']){
  const category=tool==='jobs'?'Jobs':'Referrals'
  for(const r of schedules[tool]?.runs||[])add(r.at,category,'Scheduled '+category.toLowerCase()+' check','Completed','#workspace/access',{count:r.matched,duration:r.ms})
 }
 return history.sort((a,b)=>b.at-a.at)
}
