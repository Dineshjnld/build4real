import {subscribe} from './agent-relay.mjs'
import {telegramStatus,telegramLabel} from './agent-connections.js'

function el(tag,text,cls=''){
 const node=document.createElement(tag)
 node.className=cls
 if(text!=null)node.textContent=text
 return node
}
function control(title,run){
 const node=el('button',title)
 node.type='button'
 node.onclick=run
 return node
}
function link(title,url){
 const a=el('a',title)
 a.href=url
 return a
}
function selector(title,entries){
 const node=el('select')
 node.setAttribute('aria-label',title)
 for(const [value,label] of entries)node.add(new Option(label,value))
 return node
}
const local=e=>e.execution_mode==='browser'
const stamp=e=>Date.parse(e.timestamp)
const channel=e=>local(e)?'Browser':e.channel==='team'?'Team':'Referral'
export function mergeEvents(previous,next){
 const rows=new Map(previous.map(e=>[e.sequence,e]))
 for(const e of next){
  if(!Number.isSafeInteger(e.sequence)||e.sequence<1||e.execution_mode!=='service'||
    !['team','referral'].includes(e.channel)||typeof e.message!=='string'||!Number.isFinite(stamp(e)))
   throw Error('Invalid collaboration update')
  rows.set(e.sequence,e)
 }
 const page=[...rows.values()].sort((a,b)=>a.sequence-b.sequence).slice(-200)
 const latest=new Set()
 for(let i=page.length-1;i>=0;i--){
  const row=page[i]
  if(row.requires_approval&&latest.has(row.session_id))page[i]={...row,requires_approval:false}
  latest.add(row.session_id)
 }
 return page
}
export function activityFeed(context,signal){
 const member=!context.publicDemo&&!!context.data?.profile
 const panel=el('section',null,'mc-activity')
 const header=el('div',null,'mc-traffic-head')
 const state=el('span',member?'Checking account…':'Browser only')
 state.setAttribute('role','status')
 const telegram=link('Telegram · '+(member?'Checking':'Setup'),'#agent/connections')
 header.append(el('h3','Session activity'),state,telegram)
 const filters=el('div',null,'mc-options')
 const channels=selector('Activity channel',[['','All channels'],['Browser','Browser'],['Team','Team'],['Referral','Referral']])
 const session=selector('Activity session',[['','All sessions']])
 const range=selector('Activity period',[['','All times'],['15','Last 15 minutes'],['60','Last hour'],['1440','Last 24 hours']])
 const query=el('input')
 query.type='search'
 query.placeholder='Search events or status'
 query.setAttribute('aria-label',query.placeholder)
 const list=el('ol')
 const note=el('p')
 const toggle=control('Pause feed',()=>{
  paused=!paused
  toggle.textContent=paused?'Resume feed':'Pause feed'
  if(paused){clearTimeout(timer);state.textContent='Updates paused'}
  else{draw();sync()}
 })
 const retry=control('Retry',()=>sync())
 retry.hidden=true
 filters.append(channels,session,range,query,toggle,retry)
 panel.append(header,filters,note,list)
 let events=[],paused=false,busy=false,closed=false,timer,backoff=0,nextStatus=0
 function draw(){
  if(closed)return
  const rows=[...context.turns,...events.slice().reverse()].sort((a,b)=>stamp(b)-stamp(a))
  const sessions=new Map()
  for(const row of rows){
   if(!sessions.has(row.session_id))sessions.set(row.session_id,channel(row)+' · '+new Date(row.timestamp).toLocaleTimeString()+' · '+String(row.session_id).slice(-6))
  }
  const selected=session.value
  session.replaceChildren(new Option('All sessions',''))
  for(const [id,name] of sessions)session.add(new Option(name,id))
  if(sessions.has(selected))session.value=selected
  const text=query.value.trim().toLowerCase()
  const matches=rows.filter(e=>(!session.value||e.session_id===session.value)&&(!channels.value||channel(e)===channels.value)&&
   (!range.value||stamp(e)>=Date.now()-Number(range.value)*60000)&&
   [e.message,e.event_type,e.status,e.delivery,e.source_agent_id,e.target_agent_id,e.session_id].join(' ').toLowerCase().includes(text))
  note.textContent=!rows.length?'No session updates yet. Ask AI to see browser activity here.':
   !matches.length?'No matching events. Try a different channel or time range.':
   'Newest first. Browser events describe this tab.'+(member?' Team and referral notices come from your account. Review current requests before acting.':'')
  const fragment=document.createDocumentFragment()
  for(const row of matches){
   const line=el('li'),time=el('time',new Date(row.timestamp).toLocaleString())
   time.dateTime=row.timestamp
   const detail=el('div')
   const direction=local(row)?'':row.source_agent_id==='self'?'You → Peer':'Peer → You'
   detail.append(el('strong',row.message),el('small',[channel(row),direction,row.event_type,row.status,
    row.delivery?'Telegram · '+row.delivery:''].filter(Boolean).join(' · ')))
   line.append(time,detail)
   if(!local(row)&&row.requires_approval)line.append(link('Review',row.channel==='team'?'#workspace/projects':'#referrals'))
   fragment.append(line)
  }
  list.replaceChildren(fragment)
  list.hidden=!matches.length
 }
 for(const control of [channels,session,range,query])control.oninput=()=>{list.scrollTop=0;draw()}
 const unsubscribe=subscribe(()=>{if(!paused)draw()})
 function dispose(){
  closed=true
  unsubscribe()
  clearTimeout(timer)
  events=[]
  panel.replaceChildren()
 }
 signal.addEventListener('abort',dispose,{once:true})
 window.addEventListener('b4r:clear-drafts',dispose,{signal})
 async function sync(){
  if(closed||paused||busy||document.hidden)return
  clearTimeout(timer)
  if(!member){state.textContent='Browser only';return}
  busy=true
  retry.hidden=true
  // Re-read recent rows with queued receipts so their delivery state can advance.
  const queued=events.find(e=>e.delivery==='queued'&&e.sequence>=(events.at(-70)?.sequence??0))
  const after=queued?queued.sequence-1:events.at(-1)?.sequence??0
  if(nextStatus<Date.now()){
   nextStatus=Date.now()+30000
   telegramStatus(signal).then(s=>{if(!closed)telegram.textContent='Telegram · '+telegramLabel(s)})
    .catch(()=>{if(!closed)telegram.textContent='Telegram · Unavailable'})
  }
  let more=false
  try{
   const response=await fetch('/api/agents/events?after='+after,{cache:'no-store',redirect:'error',credentials:'same-origin',
    signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])})
   if(!response.ok){
    if([401,403].includes(response.status)){events=[];draw()}
    throw Error()
   }
   const page=await response.json()
   if(closed||paused)return
   const updated=mergeEvents(events,page.events)
   more=page.events.length===100&&(updated.at(-1)?.sequence??0)>(events.at(-1)?.sequence??0)
   if(JSON.stringify(updated)!==JSON.stringify(events)){events=updated;draw()}
   backoff=0
   state.textContent=more?'Catching up…':'Account synced · '+new Date().toLocaleTimeString()
  }catch{
   if(closed||paused)return
   state.textContent='Updates delayed · Retrying'
   retry.hidden=false
   backoff=Math.min(5,backoff+1)
  }finally{
   busy=false
   if(!closed&&!paused)timer=setTimeout(sync,more?400:Math.min(60000,5000*2**backoff))
  }
 }
 document.addEventListener('visibilitychange',sync,{signal})
 window.addEventListener('online',sync,{signal})
 draw();sync()
 return panel
}
