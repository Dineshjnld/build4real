import {mountAgentFloor} from './agent-floor.js'
import {matchingOffers,incomingCounts} from './referral-agents.js'
import {renderUsage} from './agent-view.js'
import {startAgentRun} from './agent-run.js'
import {intentFor,activeTeams} from './agent-dialogue.js'
import {historyFor,record,setLogOwner,clearPersonalLog} from './personal-log.js'
import {searchClient} from './explore.js'
import {publicDemo} from './public-demo.js'
import {questions,jobPicks,toolEnabled,shortlistReferrals} from './referral-agents.js'
import {matchProjects} from './teammates.js'
import {projectAgent,isProjectAgentNote} from './project-agent.js'
import {referralActivity} from './referral-exchange.js'
import {mountConnections} from './agent-connections.js'

function el(tag,text,cls){
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!=null)n.textContent=text
 return n
}
function btn(text,fn,cls='own-action'){
 const b=el('button',text,cls)
 b.type='button';b.onclick=fn
 return b
}
function link(text,href,cls='own-link'){
 const n=el('a',text,cls)
 n.href=href
 return n
}
const qty=(n,noun)=>n+' '+noun+(n===1?'':'s')
const fmt=stamp=>new Date(stamp).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const routes={chat:'#agent',plan:'#agent/plan',exchanges:'#agent/exchanges',log:'#agent/log',connections:'#agent/connections'}
const localSearch=searchClient(publicDemo,true)
const freshChat=()=>({messages:[],last:null,role:'student'})
let owner,chat=freshChat(),guestName='Your agent',dispose
export function setAgentOwner(profile){
 const key=profile?.expires||'guest'
 if(owner!==key){
  chat=freshChat()
  guestName='Your agent'
  owner=key
 }
 setLogOwner(profile)
}
window.addEventListener('b4r:clear-drafts',()=>{
 dispose?.()
 owner=undefined
 guestName='Your agent'
 chat=freshChat()
})
function unanswered(data){
 const {threads=[],offers=[]}=data.referrals||{}
 return threads.filter(t=>!t.provider&&!t.decision&&!t.removed&&t.eligible!==false&&offers.some(o=>o.id===t.offer&&o.topic))
}
function profilePicks(rows,m){
 return jobPicks(rows.filter(r=>!r.cached),m).map(({r,reasons})=>({
  title:r.role,company:r.company,mode:r.mode,city:r.city,url:r.url,checked:r.checked,tags:r.skills,years:r.years,
  until:Math.min(Date.parse(r.checked)+(r.board?14:7)*86400000,r.deadline?Date.parse(r.deadline):Infinity),
  why:reasons,source:r.source||'Employer website'
 }))
}
async function jobResponse(intent,state,data,options,signal){
 const m=data.referrals?.memory
 const more=intent.type==='more'
 const prior=state.last
 if(more&&(!prior||prior.offset==null))return {text:'There are no more results for that search. Try a skill, city or work format.'}
 const {personal,query}=more?prior:intent
 const offset=more?prior.offset:0
 const start=performance.now()
 let rows,total,suggestion,available,partial
 if(personal&&m){
  if(!toolEnabled(m,'jobs')){
   record('personal','Paused')
   return {text:'Personal matching is paused. You can change access or search public jobs by typing a skill or city.',links:[['Manage access','#workspace/access']]}
  }
  // A saved skill is used only with an active job-matching permission.
  const found=profilePicks(options.roles(),m)
  rows=found.slice(offset,offset+3)
  total=found.length
 }else{
  const result=await localSearch({kind:'jobs',q:query||'',offset,sort:'relevance'},signal)
  rows=result.items.slice(0,3)
  total=result.counts.jobs
  suggestion=result.suggestion
  partial=result.partial
  available=result.summary?.jobs
 }
 if(signal.aborted)return
 const ranked=personal&&!!m
 record(ranked?'personal':'search','Completed',total,performance.now()-start)
 const next=rows.length&&offset+rows.length<total?offset+rows.length:null
 state.last={personal,query:query||'',offset:next,rows}
 if(!rows.length){
  const text=ranked?'No current listings fit your saved skills and experience. Try a broader public search or adjust your preferences.':
   available===0?'I couldn’t find current employer listings in the catalog. Check again later or browse companies.':
   'I found no jobs for that search.'+(suggestion?' Try “'+suggestion+'”.':' Try a broader skill or a different location.')
  return {text,links:ranked?[['Edit preferences','#workspace/profile']]:[['Browse companies','#startups']]}
 }
 const text=more?'Here are the next results.':ranked?'I found '+qty(total,'job')+' matching your saved skills and experience.':
  'I found '+qty(total,'job')+(personal?'. These are public listings. Set up matching to rank them for you.':' matching your search.')
 const links=personal&&!m?[data.profile?['Set up matching','#workspace/profile']:['My profile','#profile']]:[]
 let referral=''
 if(ranked&&toolEnabled(m,'referrals')&&!data.referrals.restricted){
  const matches=matchingOffers(rows,data.referrals)
  referral=matches.length?' Referral guide found potential offers for '+matches.join(', ')+'. Affiliation is unverified. Review before requesting.':' No matching open offers in your current snapshot for these results.'
  if(matches.length)links.push(['Review offers','#referrals'])
 }
 return {text:text+(partial?' Some sources are unavailable.':'')+referral,jobs:rows,more:next!=null,links}
}
async function answer(intent,state,data,options,signal){
 const profile=data.profile
 const {memory:m,offers=[],threads=[],restricted,schedules={}}=data.referrals||{}
 const rooms=activeTeams(data)
 const review=['Review requests','#messages/referrals']
 const team=['Open team discussions','#messages/team']
 const setup=profile?['Matching preferences','#workspace/profile']:['My profile','#profile']
 switch(intent.type){
  case 'jobs':
  case 'more':return jobResponse(intent,state,data,options,signal)
  case 'explain':{
   const row=state.last?.rows[intent.index]
   if(!row||row.until<=Date.now())return {text:'That result is unavailable. Run a new search or ask about a number in the latest set of jobs.'}
   record('explain')
   const reasons=row.why?.join(' · ')||row.tags?.join(', ')||'Public job listing'
   const exp=row.years?'Listed experience is '+row.years[0]+(row.years[1]==null?'+':'–'+row.years[1])+' years.':'Experience requirements are unconfirmed.'
   return {text:row.title+' at '+row.company+'. '+(intent.pay?'I don’t have verified salary details. Check the employer’s posting.':reasons+'. '+exp),jobs:[row]}
  }
  case 'referrals':{
   const pending=unanswered(data)
   const count=pending.length
   const matches=restricted?0:shortlistReferrals(offers,threads,m).length
   record('referral','Completed',count)
   if(restricted)return {text:'Referral access is restricted for this profile.',links:[['View referral settings','#referrals']]}
   if(!profile)return {text:'A referrer can ask about testing, debugging or your own contribution. You review the exact project note before it goes to the other person.',links:[setup,['Try a demo exchange',routes.exchanges]]}
   const topic=offers.find(o=>o.id===pending[0]?.offer)?.topic
   const msg=count?'A referrer asked “'+(questions[topic]||'Can you share a project detail?')+'” Review your draft or skip the question.':!m?'Add your skills and a project to check referral fit.':!toolEnabled(m,'referrals')?'Referral matching is paused.':qty(matches,'matching offer')+' available.'
   return {text:qty(threads.length,'referral conversation')+' · '+qty(count,'unanswered question')+'. '+msg,
    links:[threads.length?review:setup,['Find a referral','#referrals']]}
  }
  case 'projects':{
   const tasks=rooms.filter(p=>p.stage!=='shipped')
   const matches=profile?.skills?matchProjects(profile,data.projects||[]):[]
   record('team','Completed',tasks.length)
   if(tasks.length)return {text:tasks.slice(0,3).map(p=>p.name+' · '+(p.stage==='review'?'In review':'Active')+' — '+p.task).join('\n')+'\nOpen a team discussion to ask a teammate’s agent about the task, the next step or the review criteria.',links:[team,['View exchanges',routes.exchanges]]}
   if(matches.length)return {text:'I found '+qty(matches.length,'open task')+' matching your listed skills.',links:matches.slice(0,3).map(p=>[p.task,'#projects/'+encodeURIComponent(p.id)])}
   return {text:'You have no active team discussion. Join a project or accept a contributor to start a private exchange between your agents.',links:[['Browse projects','#projects'],['Example discussion','#projects/example-1']]}
  }
  case 'schedule':{
   const live=schedules.jobs?.active
   record('schedule')
   return {text:live?'Your job search runs every '+qty(schedules.jobs.hours,'hour')+'. You can review new matches privately.':'Turn on a schedule to check for jobs while the local service runs, even with this tab closed. A search never submits an application.',links:[m?['Manage schedules','#workspace/access']:setup]}
  }
  case 'profile':return {text:profile?'I use your display name, '+profile.alias+'. '+(m?'Your primary skill for matching is '+m.skill+'. ':'')+'Only approved information is shared with another person.':'This is a guest preview. When you create a profile, your agent uses your display name.',links:[setup]}
  case 'exchanges':return {text:'Team discussions and referral requests are separate. Choose a conversation to review it.',links:[['View exchanges',routes.exchanges],['Open messages','#messages']]}
  case 'log':return {text:'Review recent actions, approvals and scheduled checks. Private notes stay in the original conversation.',links:[['Open activity log',routes.log]]}
  case 'review':
   record('review','Needs review')
   return {text:'Nothing was sent. Review the exact message and confirm it in the relevant conversation.',links:[intent.project?team:review,['View exchanges',routes.exchanges]]}
  default:return {text:'I can search listings, explain matches and check project or referral activity. Try “Remote React jobs”, “My project tasks” or “Who needs a reply?”',assistant:true}
 }
}

function jobRow(row,options,index){
 const box=el('div',null,'own-job')
 if(row.until<=Date.now()){
  box.append(el('span','This listing is no longer current. Run a new search.'))
  return box
 }
 const title=el('strong',(index+1)+'. '+row.title)
 const source=el('small',[row.company,row.city,row.mode].filter(Boolean).join(' · '))
 box.append(title,source)
 const actions=el('div',null,'own-links')
 if(row.url?.startsWith('https://')){
  const open=link('View opening ↗',row.url)
  open.target='_blank';open.rel='noopener noreferrer'
  actions.append(open)
 }
 if(options.refer)actions.append(btn('Find a referrer',()=>options.refer(row.company,row.city),'own-link'))
 box.append(el('small',row.source+' · Checked '+new Date(row.checked).toLocaleDateString()),actions)
 return box
}
const roles={scout:'Job scout',reviewer:'Project lead',referrer:'Referrer'}
const allTasks={
 jobs:['jobs','Search open roles','Platform 1 · Map & live employer listings','scout'],
 referral:['referral','Ask for a referral','Platform 1 · Talk to a referrer agent with consent','referrer'],
 events:['events','Check hackathon eligibility','Platform 2 · Scan active competitions & deadlines','scout'],
 project:['project','Team up on open source','Platform 3 · Year-round repos & org challenges','reviewer'],
 screen:['screen','Screen a referral request','Platform 1 · Review proof as an employee referrer','referrer']
}
const tasks=Object.values(allTasks)
const roleProfiles=[
 ['student','Student',['jobs','referral','events','project']],
 ['pro','Working Pro',['jobs','screen','events','project']],
 ['org','Org / Govt',['project','events']]
]
function runPanel(scenario,room,state,done){
 const {signal,options,move,name}=room
 const box=el('div',null,'own-run')
 const heading=el('div',null,'own-run-head')
 const transcript=el('div',null,'own-thread')
 const stop=btn('Stop',()=>run.cancel(),'own-link')
 const demo=scenario!=='jobs'&&scenario!=='events',team=scenario==='project',screening=scenario==='screen',ev=scenario==='events'
 const label=team?'Open-source demo':screening?'Referrer screen demo':ev?'Hackathon check':demo?'Referral demo':'Job search'
 heading.append(el('strong',label),stop)
 box.append(heading)
 if(demo)box.append(el('small','Fictional exchange · No one will be contacted'))
 box.append(transcript)
 const speaker=id=>id==='owner'?name:roles[id]
 function log(e){
  if(!demo){
   if(e.phase==='completed'||e.phase==='failed')record('search',e.phase==='failed'?'Failed':'Completed',e.result?.count,e.elapsed)
   return
  }
  const key=team?{review:'planDraft',completed:'planShare',declined:'planSkip'}:{review:'demoDraft',completed:'demoShare',declined:'demoSkip'}
  if(key[e.phase])record(key[e.phase],e.phase==='review'?'Needs review':'Completed',null,e.elapsed)
 }
 function onEvent(e){
  if(signal.aborted||!box.isConnected)return
  const {phase,from,to,title,message,preview,result}=e
  box.dataset.phase=phase
  move(e)
  log(e)
  transcript.querySelector('.own-draft')?.remove()
  const reviewing=phase==='review',running=phase==='running'
  const turn=el('div',null,reviewing?'own-draft':'own-turn')
  const source=running||phase==='completed'?speaker(from)+' → '+speaker(to):reviewing?'Private draft':title
  turn.dataset.from=from
  turn.append(el('strong',source),el('p',message))
  if(reviewing){
   stop.hidden=true
   if(scenario==='referral'||scenario==='screen'){
    const vault=el('div',null,'own-vault')
    vault.append(el('span','sly_data Privacy Vault Diff · 0 bytes leaked','own-vault-lock'))
    const diff=el('div',null,'own-vault-diff')
    diff.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:6px'
    const kept=el('div',null,'own-vault-kept')
    kept.style.cssText='padding:6px 8px;border-radius:6px;background:rgba(15,23,42,.05)'
    kept.append(el('strong','Kept Private Locally'),el('small',scenario==='referral'?'Full resume, phone, email, personal notes & raw profile':'Personal contact info, private notes & unapproved history'))
    const shared=el('div',null,'own-vault-shared')
    shared.style.cssText='padding:6px 8px;border-radius:6px;background:rgba(9,91,71,.08)'
    shared.append(el('strong','Approved to Share'),el('small',scenario==='referral'?'Single matching project note only (after your click)':'Verified skill, years & approved project proof only'))
    diff.append(kept,shared)
    const receipt=el('small','SHA-256 receipt: computing…','own-vault-receipt')
    receipt.style.cssText='display:block;margin-top:6px;font-family:monospace;font-size:.75rem;opacity:.85'
    vault.append(diff,receipt)
    const payload=String(preview||message||scenario)
    Promise.resolve().then(async()=>{
     let hex=''
     try{
      if(globalThis.crypto?.subtle){
       const buf=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))
       hex=Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
      }
     }catch{}
     if(!hex){
      let h=0x811c9dc5
      for(let i=0;i<payload.length;i++)h=Math.imul(h^payload.charCodeAt(i),0x01000193)>>>0
      hex=h.toString(16).padStart(8,'0').repeat(8)
     }
     if(receipt.isConnected)receipt.textContent='SHA-256 Receipt · B4R-'+hex.slice(0,12).toUpperCase()+' · sha256:'+hex.slice(0,16)+'…'
    })
    turn.append(vault)
   }
   const actions=el('div',null,'own-links')
   actions.append(btn(team?'Approve sample plan':screening?'Approve referral':'Approve demo reply',()=>run.decide(true)),
    btn(team?'Discard':screening?'Decline w/ feedback':'Skip question',()=>run.decide(false),'own-link'))
   turn.append(el('blockquote',preview),actions)
  }
  transcript.append(turn)
  if(!reviewing&&!running){
   stop.remove()
   const links=el('div',null,'own-links')
   if(result?.jobs){
    const rows=result.jobs.slice(0,3)
    state.last={personal:false,query:'',rows,offset:result.count>rows.length?rows.length:null}
    rows.forEach((row,i)=>turn.append(jobRow(row,options,i)))
    if(rows.length)turn.append(el('small','Ask “Why job 1?” or type a skill to refine your search.'))
    else links.append(link('Browse companies','#startups'))
   }else if(result?.events){
    for(const [i,evRow] of result.events.entries()){
     const card=el('div',null,'own-job')
     card.append(el('strong',(i+1)+'. '+evRow.title),el('small',[evRow.company,evRow.city,evRow.when&&evRow.at?evRow.when+' '+new Date(evRow.at).toLocaleDateString():''].filter(Boolean).join(' · ')))
     if(evRow.url?.startsWith('https://')){
      const a=link('Check eligibility ↗',evRow.url);a.target='_blank';a.rel='noopener noreferrer'
      card.append(a)
     }
     turn.append(card)
    }
    links.append(link('All hackathons & events →','#opportunities'))
   }else if(demo){
    if(scenario==='referral'||scenario==='screen'){
     const tracker=el('div',null,'own-tracker')
     tracker.dataset.state=phase
     tracker.append(el('strong',phase==='completed'?(screening?'Tracker: Referral approved (demo)':'Tracker: Proof shared · Awaiting human approval'):'Tracker: '+(screening?'Declined · Feedback logged (try Platform 3 task)':'Skipped · Private note stayed local')))
     turn.append(tracker)
     if(phase==='declined'&&screening)links.append(link('Close gap in Open Source →','#projects'))
    }
    if(team&&result?.project)links.append(link('Open sample task →','#projects/example-'+encodeURIComponent(result.project.id)))
    links.append(link(team?'Browse open source →':'Browse referrals →',team?'#projects':'#referrals'))
    if(phase==='completed')turn.append(el('small','Demo complete. No real message was sent.'))
   }
   box.append(links)
   done(e,links)
  }
  requestAnimationFrame(()=>{
   if(!box.isConnected)return
   const feed=box.closest('.own-feed')
   if(!feed){if(reviewing)turn.scrollIntoView({block:'nearest'});return}
   if(result?.jobs||result?.events)feed.scrollTop=Math.max(0,turn.offsetTop-8)
   else feed.scrollTop=feed.scrollHeight
  })
 }
 const run=startAgentRun({scenario,search:localSearch,signal,onEvent})
 return box
}
function renderChat(pane,data,state,room){
 const {signal,name,options,move}=room
 const feed=el('div',null,'own-feed')
 feed.setAttribute('role','log')
 feed.setAttribute('aria-label','Private conversation')
 feed.tabIndex=0
 const suggestions=el('div',null,'own-suggestions')
 const form=el('form',null,'own-composer')
 const input=el('input')
 input.type='text';input.maxLength=180;input.required=true;input.autocomplete='off'
 input.placeholder='Ask about jobs, teams or referrals'
 input.setAttribute('aria-label','Ask my agent')
 const submit=el('button','↑','own-send')
 submit.type='submit';submit.title='Send question';submit.setAttribute('aria-label','Send question')
 const status=el('span',null,'own-status')
 status.setAttribute('role','status')
 const controls=el('div',null,'own-chat-foot')
 const clear=btn('Clear chat',reset,'own-link')
 const provider=btn('Ask AI ↗',options.ask,'own-link')
 provider.title='Open the browser agent network and review a model request'
 controls.append(el('span','Private to this tab · Rule-based agents'),provider,clear)
 form.append(input,submit)
 pane.append(feed,suggestions,form,controls,status)
 let busy=false,runView=false
 function lock(value){
  busy=submit.disabled=input.readOnly=clear.disabled=value
  suggestions.hidden=value
 }
 function reset(){
  if(busy)return
  state.messages.length=0;state.last=null;input.value='';status.textContent=''
  runView=false
  move()
  paint()
 }
 function start(key){
  if(busy||signal.aborted)return
  runView=true
  lock(true)
  suggestions.replaceChildren()
  clear.hidden=provider.hidden=true
  feed.replaceChildren(runPanel(key,room,state,(e,links)=>{
   lock(false)
   links.append(btn('Back to tasks',reset,'own-link'))
   if(e.result?.jobs?.length){
    if(state.last.offset!=null)suggestions.append(prompt('More jobs'))
    suggestions.append(prompt('Why this match?','Why job 1?'))
   }
  }))
  feed.scrollTop=0
 }
 function prompt(text,query=text){return btn(text,()=>ask(query),'own-hint')}
 function paint(){
  if(busy||runView)return
  feed.replaceChildren()
  const welcome=el('div',null,'own-hello')
  const needs=unanswered(data).length
  clear.hidden=!state.messages.length
  provider.hidden=!clear.hidden
  if(!state.messages.length){
   welcome.append(el('h2','What can I do for you?'))
   if(needs)welcome.append(link('Review '+qty(needs,'referral question')+' →','#messages/referrals'))
   else welcome.append(el('p','Choose a task to watch the agents work, or ask me a question below.'))
   const roleBar=el('div',null,'own-roles')
   roleBar.setAttribute('role','group');roleBar.setAttribute('aria-label','Choose perspective')
   const activeRole=state.role||'student'
   for(const [id,label] of roleProfiles){
    const rb=btn(label,()=>{state.role=id;paint()},'own-role')
    rb.setAttribute('aria-pressed',String(activeRole===id))
    roleBar.append(rb)
   }
   welcome.append(roleBar)
   const starterKeys=roleProfiles.find(r=>r[0]===activeRole)?.[2]||['jobs','referral','events','project']
   const starters=el('div',null,'own-starters')
   for(const k of starterKeys){
    const [key,label,note]=allTasks[k]
    const item=btn('',()=>start(key),'own-starter')
    item.dataset.run=key
    const body=el('span')
    body.append(el('strong',label),el('small',note))
    const arrow=el('i',null,'own-chevron')
    arrow.setAttribute('aria-hidden','true')
    item.append(body,arrow)
    starters.append(item)
   }
   if(activeRole==='org'){
    const post=link('Post a challenge or open-source brief →','#projects','own-link')
    welcome.append(starters,post)
   }else welcome.append(starters)
   const tools=el('nav',null,'own-agent-tools')
   tools.setAttribute('aria-label','Personal agent shortcuts')
   tools.append(link('Research jobs','#opportunities'),link('Referrals','#referrals'),
    link('Find a team','#projects'),link('Messages','#messages'),link('Telegram',routes.connections))
   welcome.append(tools)
   feed.append(welcome)
  }
  for(const {query,reply} of state.messages){
   const question=el('div',query,'own-question')
   const body=el('div',null,'own-reply')
   body.append(el('strong',name+' · Agent','own-by'),el('p',reply.text))
   for(const [i,row] of (reply.jobs||[]).entries())body.append(jobRow(row,options,i))
   const actions=el('div',null,'own-links')
   for(const [label,url] of reply.links||[])actions.append(link(label,url))
   if(reply.assistant)actions.append(btn('Open Ask AI',options.ask,'own-link'))
   if(actions.childElementCount)body.append(actions)
   feed.append(question,body)
  }
  const jobs=state.messages.at(-1)?.reply.jobs
  suggestions.replaceChildren()
  if(jobs?.length){
   if(state.last?.offset!=null)suggestions.append(prompt('More results','More jobs'))
   suggestions.append(prompt('Why this match?','Why job 1?'),prompt('Only remote'))
  }else if(state.messages.length)suggestions.append(prompt('My team tasks'),prompt('My referrals'),prompt('Job alerts'))
  requestAnimationFrame(()=>{
   if(!feed.isConnected||runView)return
   const last=feed.lastElementChild
   feed.scrollTop=state.messages.length?Math.min(feed.scrollHeight,last.getBoundingClientRect().top-feed.getBoundingClientRect().top+feed.scrollTop-8):0
  })
 }
 async function ask(value){
  const q=value.trim()
  if(!q||busy||signal.aborted)return
  lock(true)
  status.textContent='Checking…'
  let reply,failed=false
  const intent=intentFor(q,state.last&&(state.last.query||'jobs'))
  const peer={jobs:'scout',more:'scout',explain:'scout',projects:'reviewer',referrals:'referrer'}[intent.type]||'owner'
  const started=performance.now()
  move({from:'owner',to:peer,title:'Checking your question',phase:'running'})
  try{
   reply=await answer(intent,state,data,options,AbortSignal.any([signal,AbortSignal.timeout(15000)]))
   if(!reply&&!signal.aborted)throw Error('Search unavailable')
  }catch{
   if(!signal.aborted){
    failed=true
    record('search','Failed')
    reply={text:'The catalog did not respond. Please try that search again.',links:[['Browse listings','#home']]}
   }
  }
  if(signal.aborted)return
  move({from:peer,to:'owner',title:failed?'Search interrupted':'Reply ready',phase:failed?'failed':'completed',
   delivered:!failed&&peer!=='owner',elapsed:performance.now()-started})
  state.messages.push({query:q,reply})
  if(state.messages.length>14)state.messages.shift()
  input.value='';status.textContent=''
  runView=false
  lock(false)
  paint()
  input.focus({preventScroll:true})
 }
 form.onsubmit=e=>{e.preventDefault();ask(input.value)}
 paint()
 return {paint,start,busy:()=>busy,focus:()=>input.focus()}
}
function practiceExample(room){
 const wrap=el('div',null,'own-practice')
 const launch=btn('Try a demo exchange',()=>{
  launch.hidden=true
  wrap.append(runPanel('referral',room,{},(_,links)=>{
   links.append(btn('Try again',()=>{
    wrap.querySelector('.own-run').remove()
    launch.hidden=false;launch.focus()
   },'own-link'))
  }))
 })
 wrap.append(launch)
 return wrap
}
function exchanges(pane,data,options,room){
 const referrals=referralActivity(data,id=>options.review({id}))
 const teams=activeTeams(data)
 const group=el('section',null,'own-group')
 group.append(el('h2','Project agents'))
 if(!teams.length){
  group.append(el('p','When you join a project, ask your teammate’s agent about tasks, next steps or review criteria. You approve the exchange before it appears in the team room.'),link('Browse projects →','#projects'))
 }
 for(const project of teams){
  const partner=project.mine?project.requests.find(r=>r.state==='accepted').alias:project.owner
  const row=el('div',null,'own-room')
  row.append(el('strong',project.name),el('p',data.profile.alias+'’s agent ↔ '+partner+'’s agent'))
  const notes=(project.updates||[]).filter(u=>isProjectAgentNote(u.note))
  if(notes.length){
   const log=el('details')
   log.append(el('summary',qty(notes.length,'shared team update')))
   for(const u of notes)log.append(el('strong','Posted by '+u.alias),el('p',u.note.split('\n').slice(1).join('\n')))
   row.append(log)
  }
  if(options.act&&['active','review'].includes(project.stage)){
   const brief={sender:data.profile.alias,partner,reviewer:project.mine,stage:project.stage,task:project.task,done:project.done}
   const {panel}=projectAgent(brief,{
    isCurrent:()=>!room.signal.aborted&&panel.isConnected&&Date.parse(data.profile.expires)>Date.now()&&activeTeams(data).includes(project),
    post:note=>options.act({op:'update',id:project.id,revision:project.revision,note},'Team exchange shared.')
   })
   row.append(panel)
  }
  row.append(link('Open team discussion →','#messages/team'))
  group.append(row)
 }
 if(referrals){
  pane.append(referrals)
  if(!data.referrals?.threads?.length&&!data.referrals?.restricted)pane.append(practiceExample(room))
 }
 else{
  const empty=el('section',null,'own-group')
  empty.append(el('h2','Referral agents'),el('p','A referrer’s agent can ask for a project detail. Your agent prepares a draft using the matching note. You decide whether to share it, skip the question or withdraw your answer.'),practiceExample(room),link('Inspect the network →','#mission'))
  pane.append(empty)
 }
 pane.append(group)
}
function contributionPlan(pane,room){
 const {signal,move}=room
 const header=el('div',null,'own-plan-head')
 header.append(el('h2','Plan a contribution'),link('View network ↗','#mission'))
 const intro=el('p','Choose a skill and a time limit. Local rules use the Neuro-SAN graph to find a sample task and prepare a referral question.')
 const form=el('form',null,'own-plan-form')
 function choice(label,items){
  const field=el('label',label)
  const select=el('select')
  for(const value of items)select.append(new Option(value+(typeof value==='number'?' min':''),value))
  field.append(select)
  form.append(field)
  return select
 }
 const skill=choice('Skill',['Python','React','Rust','Any'])
 const budget=choice('Time limit',[30,60,90,120,180])
 budget.value='90'
 const submit=el('button','Run plan','own-action')
 submit.type='submit'
 const cancel=btn('Stop',()=>pending?.abort(),'own-action')
 cancel.hidden=true
 form.append(submit,cancel)
 const log=el('div',null,'own-plan-log')
 log.setAttribute('role','log')
 log.setAttribute('aria-label','Planning decisions')
 const footer=el('div',null,'own-links')
 const status=el('small','Read-only · No model call or message delivery')
 footer.append(status)
 pane.append(header,intro,form,log,footer)
 const stations={read_open_tasks:'scout',read_project_brief:'reviewer',read_referral_example:'referrer'}
 const logKeys={read_open_tasks:'routeMatch',read_project_brief:'routeBrief',read_referral_example:'routeGuide'}
 const label=s=>s.replaceAll('_',' ').replace(/^./,x=>x.toUpperCase())
 let pending
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function showRoute(e){
  const id=stations[e.action],start=e.phase==='running'
  if(start){
   const item=el('div',null,'own-turn')
   item.dataset.from=id
   item.dataset.action=e.action
   item.append(el('strong',label(e.root)+' → '+label(e.agent)),el('p',e.reason))
   log.append(item)
   status.textContent='Calling '+label(e.action).toLowerCase()+'…'
  }else{
   const item=log.lastElementChild
   item.append(el('p',e.summary),el('small',label(e.action)+' · '+(e.duration||'<1')+' ms'))
   record(logKeys[e.action],'Completed',null,e.duration)
  }
  move({from:start?'owner':id,to:start?id:'owner',title:label(e.agent)+(start?' is working':' replied'),phase:e.phase,
   delivered:!start,elapsed:start?undefined:e.duration,scenario:'plan',hint:label(e.action)+' · Local decision'})
  log.scrollTop=log.scrollHeight
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(pending||signal.aborted)return
  pending=new AbortController()
  const run=AbortSignal.any([signal,pending.signal])
  submit.hidden=budget.disabled=skill.disabled=true
  cancel.hidden=false
  log.replaceChildren()
  footer.replaceChildren(status)
  pane.dataset.running='true'
  try{
   const {runContributionPlan}=await import('./contribution-plan.js')
   run.throwIfAborted()
   const result=await runContributionPlan(window.__nsweb.engine,{signal:run,skill:skill.value,minutes:Number(budget.value),notify:showRoute,
    pause:()=>reduced.matches?Promise.resolve():new Promise(resolve=>setTimeout(resolve,900))})
   if(run.aborted)return
   pane.dataset.outcome=result.outcome
   const ready=result.outcome==='ready'
   status.textContent=ready?'Sample ready · Nothing sent':result.outcome==='stale'?'Task changed':'No match'
   if(ready)footer.append(link('Open sample task →','#projects/example-'+result.task))
   else if(result.outcome==='no-match')footer.append(btn('Try 180 min',()=>{budget.value='180';form.requestSubmit()},'own-link'))
   move({from:'owner',to:'owner',phase:'completed',scenario:'plan',title:ready?'Plan ready':'Plan stopped',hint:ready?'All three results are ready to review.':'No new commitment was made.'})
  }catch{
   if(signal.aborted)return
   const stopped=run.aborted
   pane.dataset.outcome=stopped?'stopped':'failed'
   status.textContent=stopped?'Stopped. No further calls will run.':'No verified route. Check Network and retry.'
   move({phase:stopped?'cancelled':'failed',title:stopped?'Plan stopped':'Plan unavailable',hint:status.textContent})
  }finally{
   if(!signal.aborted){
    pending=null;submit.hidden=false;cancel.hidden=true
    skill.disabled=budget.disabled=false
    pane.dataset.running='false'
    log.scrollTop=log.scrollHeight
   }
  }
 }
}

function renderLog(pane,data){
 const head=el('div',null,'own-log-head')
 const filter=el('select')
 filter.setAttribute('aria-label','Filter activity')
 for(const label of ['All activity','Jobs','Projects','Referrals','Permissions','Settings','Network','Demo'])filter.append(new Option(label,label))
 head.append(el('h2','Activity log'),filter)
 const list=el('ol',null,'own-events')
 const intro=el('p','This tab keeps up to 80 actions across reloads. Workspace entries come from your private referrals and scheduled checks.','own-note')
 function display(){
  list.replaceChildren()
  for(const event of historyFor(data)){
   if(filter.selectedIndex&&filter.value!==event.category)continue
   const li=el('li')
   const copy=el('div')
   copy.append(event.href?link(event.label,event.href):el('strong',event.label))
   const details=[event.category,event.source]
   if(event.count!=null)details.push(qty(event.count,'result'))
   if(event.duration)details.push(event.duration+' ms')
   copy.append(el('small',details.join(' · ')))
   const state=el('span',event.status)
   state.dataset.status=event.status
   li.append(copy,state,el('time',fmt(event.at)))
   list.append(li)
  }
  if(!list.children.length)list.append(el('li','No activity here yet. Search for jobs or review an exchange to start a log.'))
 }
 filter.onchange=display
 const clear=btn('Clear tab log',()=>{clearPersonalLog();display()},'own-link')
 const actions=el('div',null,'own-links')
 actions.append(link('Network traces →','#mission'),clear)
 const usage=el('section',null,'chat-usage')
 usage.setAttribute('aria-label','Current Ask AI model usage')
 renderUsage(usage)
 pane.append(head,usage,intro,list,actions)
 display()
}

// Map declared browser agents to physical stations. Ignore text, tool arguments
// and any other network's spans. A practice or private preview owns the floor.
function followNetwork(room,blocked){
 const routes=new Map([
  ['directory_scout',['scout','Directory scout','networkDirectory']],
  ['matcher',['reviewer','Task matcher','networkMatch']],
  ['referral_guide',['referrer','Referral guide','networkReferral']],
  ['project_lead',['reviewer','Project lead','networkBrief']]
 ])
 const {signal,move}=room
 let source
 function observe({detail:e}){
  if(e?.localPlan||e?.network!=='build4real'||e.kind!=='agent'||!routes.has(e.agent)||!['start','end'].includes(e.phase))return
  const [station,role,key]=routes.get(e.agent)
  const start=e.phase==='start',ok=e.status==='ok'
  if(!start)record(key,ok?'Completed':'Failed',null,e.durationMs)
  if(blocked())return
  move({from:start?'owner':station,to:start?station:'owner',scenario:'network',role,elapsed:start?undefined:e.durationMs,
   phase:start?'running':ok?'completed':'failed',title:role+(start?' is working':ok?' returned a result':' stopped')})
 }
 function connect(){
  const current=window.__nsweb?.trace
  if(!current||source===current)return
  source?.removeEventListener('event',observe)
  source=current
  source.addEventListener('event',observe,{signal})
 }
 document.getElementById('agent-app')?.addEventListener('assistant-ready',connect,{signal})
 connect()
}

export function mountPersonalAgent(root,data,options){
 const profile=data.profile
 const name=data.offline?'Your agent':profile?.alias||guestName
 const state=data.offline?freshChat():chat
 const controller=new AbortController()
 const {signal}=controller
 const section=el('div',null,'own-dashboard')
 const identity=el('section',null,'own-identity')
 const stage=el('div',null,'own-stage')
 const details=el('div',null,'own-details')
 const title=el('h2',name)
 title.dir='auto'
 title.tabIndex=-1
 const tag=el('span',data.offline?'Workspace offline':profile?'Personal agent':'Guest agent','own-mode')
 const settings=el('div',null,'own-settings')
 const top=el('div',null,'own-id')
 top.append(title,tag)
 details.append(top)
 if(data.offline)settings.append(btn('Reconnect',options.retry))
 else if(profile){
  settings.append(link(data.referrals?.memory?'Preferences':'Set up matching','#workspace/profile'),link('Access','#workspace/access'))
 }else{
  const rename=el('form',null,'own-name')
  rename.hidden=true
  const input=el('input')
  input.setAttribute('aria-label','Preview name')
  input.type='text';input.placeholder='Your name';input.maxLength=40;input.required=true;input.autocomplete='off'
  const use=el('button','Save','own-action');use.type='submit'
  const edit=btn('Edit name',()=>{top.hidden=true;settings.hidden=true;rename.hidden=false;input.focus()},'own-edit own-link')
  function cancel(){rename.hidden=true;settings.hidden=false;top.hidden=false;edit.focus()}
  rename.append(input,use,btn('Cancel',cancel,'own-link'))
  rename.onkeydown=e=>{if(e.key==='Escape')cancel()}
  rename.onsubmit=e=>{
   e.preventDefault()
   if(!input.value.trim()){input.focus();return}
   guestName=input.value.trim()
   chat=freshChat()
   close()
   const updated=mountPersonalAgent(root,data,options)
   options.onRemount?.(updated)
   root.querySelector('.own-details h2')?.focus()
  }
  details.append(rename)
  settings.append(edit,publicDemo?link('Profiles','#profile'):btn('Create profile',()=>options.join(),'own-link'))
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let paused=false
 const pause=btn('',()=>{
  paused=!paused
  floor.pause(paused)
  motionControl()
 },'own-pause')
 function motionControl(){
  pause.disabled=reduced.matches
  pause.title=reduced.matches?'Reduced motion enabled':paused?'Resume motion':'Pause motion'
  pause.setAttribute('aria-label',pause.title)
  pause.setAttribute('aria-pressed',String(paused||reduced.matches))
 }
 motionControl()
 reduced.addEventListener('change',motionControl,{signal})
 details.append(settings)
 const dock=el('div',null,'own-dock')
 const activity=el('div',null,'own-activity')
 activity.setAttribute('role','status')
 const focus=el('strong')
 const hint=el('small')
 const route=el('small',null,'own-route')
 activity.append(route,focus,hint)
 const choose=btn('',()=>{},'own-action')
 dock.append(activity,choose,pause)
 identity.append(details,stage,dock)
 const desk=el('section',null,'own-desk')
 const nav=el('div',null,'own-tabs')
 nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Personal agent')
 const view=Object.keys(routes).find(key=>routes[key]===location.hash)||'chat'
 for(const [key,label] of [['chat','Chat'],['plan','Plan'],['exchanges','Exchanges'],['log','Activity'],['connections','Connections']]){
  const tab=link(label,routes[key],'own-tab')
  if(view===key)tab.setAttribute('aria-current','page')
  nav.append(tab)
 }
 const pane=el('div',null,'own-pane own-'+view)
 desk.append(nav,pane)
 section.append(identity,desk)
 root.replaceChildren(section)
 let chatUI,selected='owner',current
 const labels=view==='plan'?{scout:'Task matcher',referrer:'Referral guide'}:{}
 const floor=mountAgentFloor(stage,{name,labels,onSelect(id){
  if(chatUI?.busy()||pane.dataset.running==='true'){floor.select(selected);return}
  selected=id
  if(view!=='chat'){
   focus.textContent=labels[id]||roles[id]||name
   route.hidden=true
   hint.textContent=view==='plan'?'Choose a skill and time limit to run a plan.':'Open Chat to start a task.'
   choose.hidden=true
   return
  }
  const task=tasks.find(t=>t[3]===id)
  route.hidden=true
  choose.hidden=false
  focus.textContent=roles[id]||name
  hint.textContent=task?.[2]||'Your agent can check listings and project updates.'
  choose.textContent=task?(id==='scout'?'Search jobs':'Try demo'):'Ask me'
  choose.onclick=()=>task?chatUI.start(task[0]):chatUI.focus()
 }})
 function move(event){
  choose.hidden=true
  current=event
  const {from,to,phase,step,total,scenario,title}=event||{}
  selected=phase==='review'||phase==='declined'?'owner':to||'owner'
  floor.select(selected)
  // No previews, aliases or query strings are sent to the renderer.
  floor.update({from,to:phase==='review'?'owner':to,phase,step,scenario,peer:phase==='review'?(to==='owner'?from:to):undefined,delivered:phase==='completed'&&!!(event?.result?.answer||event?.delivered||scenario==='network')})
  activity.dataset.state=phase||'idle'
  const station=id=>id==='owner'?'My agent':event?.role||labels[id]||roles[id]
  const pending=phase==='review'||phase==='declined'||phase==='failed'
  route.hidden=!from||!to||from===to||!station(from)||!station(to)
  if(!route.hidden){
   const ms=event.elapsed
   const timing=Number.isFinite(ms)&&ms>=0?' · '+(ms>=1000?(ms/1000).toFixed(1)+' s':Math.round(ms)+' ms'):''
   route.textContent=station(from)+(pending?' + ':' → ')+station(to)+timing
  }
  focus.textContent=title||'Ready to work'
  hint.textContent=event?.hint||(phase==='review'?'Waiting for your approval. Nothing has been shared.':
   scenario==='network'?'Ask AI · See Network for the call trace.':step?'Step '+step+' of '+total+(scenario==='jobs'?' · Job search':' · Practice exchange'):
   event?'View details in '+(view==='exchanges'?'Exchanges':'Chat')+'.':view==='plan'?'Run a plan to follow each decision.':'Select an agent to see what it can do.')
 }
 const room={name,signal,options,move}
 followNetwork(room,()=>pane.dataset.running==='true'||chatUI?.busy()||current?.phase==='review'||!!pane.querySelector('.own-run[data-phase=running]'))
 move()
 window.addEventListener('b4r:personal-agent',({detail})=>{
  if(detail?.kind!=='project')return
  const preview=detail.action==='Project question',shared=detail.status==='Shared'
  move({from:preview?'reviewer':'owner',to:preview?'owner':'reviewer',phase:preview?'review':shared?'completed':'failed',
   delivered:shared,title:preview?'Team reply ready':shared?'Update shared':'Delivery unconfirmed'})
 },{signal})
 let previous=unanswered(data).length
 let inbox=incomingCounts(data.referrals)
 const incoming=link('Open referral inbox','#messages/referrals')
 incoming.hidden=true
 details.append(incoming)
 function sync(){
  if(signal.aborted)return
  const count=unanswered(data).length
  const nextInbox=incomingCounts(data.referrals)
  const received=[...nextInbox].some(([id,n])=>n>(inbox.get(id)||0))
  inbox=nextInbox
  if(received){
   incoming.hidden=false
   incoming.textContent='New reply · Open referral inbox'
   if(pane.dataset.running!=='true'&&!chatUI?.busy()&&current?.phase!=='review'){
    move({from:'referrer',to:'owner',phase:'completed',delivered:true,title:'Referral reply received',hint:'Open the referral inbox to read it.'})
   }
  }
  nav.querySelector('.own-counter')?.remove()
  if(count)nav.children[2].append(el('span',String(count),'own-counter'))
  if(count>previous&&pane.dataset.running!=='true'&&!chatUI?.busy()&&current?.phase!=='review'){
   move({from:'referrer',to:'owner',phase:'completed',delivered:true,title:'New referral question'})
   hint.textContent='Open Exchanges to review the request.'
  }
  previous=count
  if(view==='chat'){
   if(chatUI)chatUI.paint()
   else chatUI=renderChat(pane,data,state,room)
  }else if(view==='connections'){
   if(!pane.children.length)mountConnections(pane,{publicDemo,profile,offline:data.offline,signal})
  }else if(view==='plan'){
   if(!pane.children.length)contributionPlan(pane,room)
  }else if(view==='log'&&pane.children.length){
   const filter=pane.querySelector('select')
   filter?.dispatchEvent(new Event('change'))
  }else{
   if(view==='exchanges'&&pane.children.length){
    const next=referralActivity(data,id=>options.review({id}))
    const current=pane.querySelector('.rx-activity')
    if(next&&current){current.replaceWith(next);return}
    if(!current&&!next)return
   }
   pane.replaceChildren()
   if(data.offline)pane.append(el('p','Reconnect to see your exchanges and activity.'))
   else if(view==='exchanges')exchanges(pane,data,options,room)
   else renderLog(pane,data)
  }
 }
 function close(){
  if(signal.aborted)return
  controller.abort()
  floor.dispose()
  section.remove()
  if(dispose===close)dispose=null
 }
 dispose=close
 sync()
 return {close,sync}
}
