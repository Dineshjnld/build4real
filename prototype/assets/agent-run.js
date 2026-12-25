// A visual run is an in-memory view of a private browser search or a practice
// exchange. Never put a run event in telemetry: a review contains an exact draft.
import {publicDemo,samples} from './public-demo.js'
import {matchProjects} from './teammates.js'

let workerSearch
async function privateSearch(request,signal){
 const {searchClient}=await import('./explore.js')
 signal.throwIfAborted()
 workerSearch??=searchClient(publicDemo,true)
 return workerSearch(request,signal)
}

function currentListings(catalog){
 if(!Array.isArray(catalog?.items)||!Number.isInteger(catalog.counts?.jobs))throw Error('Missing catalog')
 const now=Date.now()
 const jobs=[]
 for(const row of catalog.items){
  if(row.kind!=='jobs'||row.cached||!(row.until>now)||!(Date.parse(row.checked)<=now))continue
  let url
  try{url=new URL(row.url)}catch{continue}
  if(url.protocol!=='https:'||url.username||url.password)continue
  const {title,company,city,mode,tags,why,source,checked,years,until}=row
  jobs.push({title,company,city,mode,url:url.href,tags,why,source,checked,years,until})
 }
 // Catalog counts span pages. Subtract records that expired while the scout
 // was checking them, but never advertise unseen results on an empty page.
 const rejected=catalog.items.length-jobs.length
 const count=jobs.length?Math.max(jobs.length,catalog.counts.jobs-rejected):0
 return {jobs,count,partial:!!catalog.partial,suggestion:catalog.suggestion||''}
}

async function findJobs({query='',search=privateSearch},{move,finish,signal}){
 const request={kind:'jobs',q:query.trim().slice(0,240),sort:'relevance',offset:0}
 await move('owner','scout','Search requested','Check current openings in the job catalog.')
 const response=await search(request,AbortSignal.any([signal,AbortSignal.timeout(15000)]))
 await move('scout','owner','Checking listings','I’ll check the listing dates and links before showing results.')
 const result=currentListings(response)
 const {count,suggestion,partial}=result
 let message
 if(count){
  message=count+(count===1?' listing matches.':' listings match.')
  message+=partial?' Some sources are unavailable.':' Verify availability with the employer.'
 }else if(suggestion)message='No current matches. Try “'+suggestion+'”.'
 else message=partial?'No matches in the available sources. Check again later.':'No current matches. Try a different skill or city.'
 finish('completed','scout','owner',count?'Job search complete':'No current matches',message,{result})
}

async function askReferrer({sample=0},{move,review,finish,signal}){
 await move('owner','scout','Sample referral','Compare a fictional candidate’s project and experience with referral criteria.')
 const {sampleIntroduction}=await import('./referral-demo.js')
 signal.throwIfAborted()
 const pair=await sampleIntroduction(sample)
 if(!pair.offer){
  finish('failed','scout','owner','No matching offer','No sample referrer met the criteria. No request was sent.')
  return
 }
 const {name,company,city,role,skill,topic}=pair.offer
 const result=Object.freeze({offer:Object.freeze({name,company,city,role,skill,topic})})
 await move('owner','referrer','Introduction request',pair.messages[0][1],{result})
 await move('referrer','owner','Referrer question',pair.messages[1][1],{result})
 if(!pair.answer){
  finish('failed','owner','referrer','Missing evidence','No saved sample note answers that question. Nothing was shared.',{result})
  return
 }
await review('referrer',result,pair.answer,'Review the sample answer',
  'Only this note will appear in the demo conversation with '+name+'.','Sample reply delivered')
}

async function checkEvents({search=privateSearch},{move,finish,signal}){
 await move('owner','scout','Hackathon check','Scanning active competitions and hackathons against open dates.')
 const response=await search({kind:'events',q:'',sort:'recent',offset:0},AbortSignal.any([signal,AbortSignal.timeout(15000)]))
 const now=Date.now()
 const rows=(response?.items||[]).filter(r=>r.kind==='events'&&r.url?.startsWith('https://')&&(r.until>now||!r.until)).slice(0,3)
 const total=Math.max(rows.length,response?.counts?.events||0)
 const events=rows.map(({title,company,city,mode,url,at,when,tags})=>({title,company,city,mode,url,at,when,tags:tags||[]}))
 const msg=events.length?total+(total===1?' open event fits':' open events fit')+' current dates. Verify eligibility on the organizer page.':'No active hackathons or competitions found in the current snapshot.'
 finish('completed','scout','owner',events.length?'Hackathon brief ready':'No active events',msg,{result:{events,count:total}})
}

async function screenReferral({sample=0},{move,review,finish,signal}){
 await move('owner','referrer','Incoming referral request','A student agent shared a project brief and requested a referral check.')
 const {sampleIntroduction}=await import('./referral-demo.js')
 signal.throwIfAborted()
 const pair=await sampleIntroduction(sample)
 if(!pair.offer||!pair.answer){
  finish('failed','referrer','owner','Incomplete request','Candidate agent did not provide the requested evidence. Ask for proof before referring.')
  return
 }
 const {seeker,offer}=pair
 const result=Object.freeze({seekerName:seeker.name,project:seeker.project,company:offer.company,role:offer.role,topic:offer.topic})
 await move('scout','owner','Criteria checked',seeker.skill+' · '+seeker.years+' yrs matches '+offer.role+' ('+offer.minimum+'–'+offer.maximum+' yrs).',{result})
 await review('scout',result,pair.answer,'Screen candidate evidence ('+seeker.name+')',
  'Approve to send your referral confirmation to '+seeker.name+'’s tracker, or decline with actionable feedback.','Referral approved (demo)')
}

async function teamUp({query=''},{move,review,finish}){
 await move('owner','scout','Find a teammate','Match a skill to the shortest open task on the sample board.')
 const {projects}=samples()
 const matches=matchProjects({skills:query.trim().slice(0,240)||'Python'},projects)
 const best=matches[0]||matchProjects({skills:'Python'},projects)[0]||projects[0]
 if(!best){
  finish('failed','scout','owner','No open sample tasks','The sample board is empty. Reset the sample tasks to practice a handoff.')
  return
 }
 const {id,name,owner,task,done,minutes,skill}=best
 const project=Object.freeze({id,name,owner,task,done,minutes,skill})
 const result=Object.freeze({project,fallback:!matches.length})
 const intro=result.fallback?'No exact skill match. Practice with ':'I found '
 await move('scout','owner','Sample teammate',intro+owner+' on '+best.project+' · '+skill+' · '+minutes+' min.',{result})
 await move('reviewer','owner','First task',task+'. '+done,{result})
 const proposal='I’ll take “'+task+'” and budget '+minutes+' minutes. I’ll use your review criteria, “'+done+'”'
 await review('reviewer',result,proposal,'Review the handoff',
  'Approve this sample plan to share it with '+owner+'’s agent in the demo.','Sample plan delivered')
}

const workflows={jobs:findJobs,referral:askReferrer,project:teamUp,events:checkEvents,screen:screenReferral}

// onEvent receives {scenario,phase,from,to,title,message,step,total,elapsed}.
// The returned done promise resolves exactly once, including on cancellation.
// Only a literal boolean decision on the current preview can finish a handoff.
export function startAgentRun(options){
 const {scenario,onEvent=()=>{},signal:parent}=options
 const reducedMotion=options.reducedMotion??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 if(typeof scenario!=='string'||!Object.hasOwn(workflows,scenario))throw new TypeError('Unknown agent scenario')
 const controller=new AbortController()
 const {signal}=controller
 const started=performance.now()
 const total=scenario==='jobs'||scenario==='events'?3:scenario==='screen'?4:5
 let step=0,ended=false,gate,resume,resolve
 const done=new Promise(r=>{resolve=r})
 function event(phase,from,to,title,message,extra){
  return {scenario,phase,step,total,from,to,title,message,elapsed:Math.round(performance.now()-started),...extra}
 }
 function finish(phase,from,to,title,message,extra){
  if(ended)return
  ended=true
  parent?.removeEventListener('abort',cancel)
  controller.abort()
  resume?.()
  gate?.(false)
  gate=null
  if(phase==='cancelled')step=Math.max(step,1)
  else step=Math.min(total,step+1)
  const result=event(phase,from,to,title,message,extra)
  resolve(result)
  onEvent(result)
 }
 function cancel(){
  finish('cancelled','owner','owner','Run stopped','No further actions will run.')
 }
 function decide(approved){
  if(!gate||typeof approved!=='boolean')return false
  const accept=gate
  gate=null
  accept(approved)
  return true
 }
 async function move(from,to,title,message,extra){
  signal.throwIfAborted()
  step++
  onEvent(event('running',from,to,title,message,extra))
  signal.throwIfAborted()
  // Pause between observable transitions so people can follow each handoff.
  if(!reducedMotion)await new Promise(next=>{
   const timer=setTimeout(()=>resume?.(),850)
   resume=()=>{clearTimeout(timer);resume=null;next()}
  })
  signal.throwIfAborted()
 }
 async function review(to,result,preview,title,message,delivered){
  signal.throwIfAborted()
  const decision=new Promise(accept=>{gate=accept})
  step++
  onEvent(event('review','owner',to,title,message,{preview,result}))
  const approved=await decision
  if(ended)return
  if(approved)finish('completed','owner',to,delivered,preview,{result:{...result,answer:preview}})
  else finish('declined','owner',to,'Draft discarded','No reply was shared.',{result})
 }
 parent?.addEventListener('abort',cancel,{once:true})
 queueMicrotask(async()=>{
  if(ended)return
  if(parent?.aborted)return cancel()
  try{
   await workflows[scenario](options,{move,review,finish,signal})
  }catch{
   if(!ended)finish('failed',scenario==='jobs'?'scout':'owner','owner','Run interrupted',
    scenario==='jobs'?'The job catalog did not respond. Try the search again.':'The sample could not load. Nothing was shared.')
  }
 })
 return {cancel,decide,done}
}
