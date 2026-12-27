import {networkName,networkNodes,networkBranches,practiceRun} from './mission-traces.js'

// The read-only inspector receives counts and timings. No messages or evidence.
const part=(tag,cls,value)=>{
 const el=document.createElement(tag)
 el.className=cls
 if(value!=null)el.textContent=value
 return el
}
function control(label,cls,click){
 const el=part('button',cls,label)
 el.type='button'
 el.onclick=click
 return el
}
export function instrument(label,compute){
 const start=performance.now()
 const output=compute()
 return {output,metric:{label,elapsed:performance.now()-start,count:output.length}}
}
const timing=duration=>duration<.1?'< 0.1 ms':duration.toFixed(1)+' ms'

export function agentView({metrics,online,paused,restricted,rankingOn,referralsOn,pending,replies,cityCount,show,openMap}){
 const inspect=()=>{
  const dialog=part('dialog','agent-inspector')
  dialog.setAttribute('aria-labelledby','activity-title')
  const title=part('h2','','Agent activity')
  title.id='activity-title'
  const header=part('div','inspect-header')
  header.append(part('span','agent-face'),title,control('Close','',()=>dialog.close()))
  const steps=part('ol','inspect-steps')
  const [catalog,ranking,screening]=metrics
  const state=paused?'Matching is paused.':!online?'Set up preferences to personalize these results.':'Job matching is off in Access.'
  const route=(q)=>{dialog.close();show('Matches',q)}
  function add(metric,description,action,run,label){
   const row=part('li','inspect-step')
   const top=part('div','inspect-line')
   top.append(part('strong','',metric.label),part('small','',label||timing(metric.elapsed)))
   row.append(top,part('p','',description))
   if(action)row.append(control(action,'inspect-link',run))
   steps.append(row)
  }
  add(catalog,catalog.count+' current listings in '+cityCount+' cities after freshness checks. Confirm each role on its employer page.',catalog.count?'See roles on map':'',()=>{dialog.close();openMap('roles')})
  add(ranking,rankingOn?ranking.count+' roles match your skill and any listed experience range. Keyword matches come first.':state,rankingOn?'See job picks':'',()=>route('My job picks'),rankingOn?'':'Off')
  add(screening,restricted?'Referral access is restricted.':referralsOn?screening.count+' eligible offers after checking your keyword, skill and experience. Your offers and existing requests are excluded.':'Your agent needs permission to compare your profile with referral criteria.',referralsOn?'Check match criteria':'',()=>route('Explain matches'),referralsOn?'':'Off')
  add({label:'Introduction review'},pending?pending+' awaiting your review, including '+replies+' follow-up questions.':'No introductions need your approval right now.',pending?'Review requests':'',()=>{dialog.close();show('Inbox','Pending approvals')},'Human approval')
  const note=part('p','inspect-foot','These checks run in this browser. No model tokens used. Nothing is shared by opening this view.')
  dialog.append(header,part('p','inspect-intro','Current workspace results and local processing times'),steps,note)
  document.body.append(dialog)
  dialog.addEventListener('close',()=>dialog.remove(),{once:true})
  dialog.showModal()
 }
 const figure=control('','agent-figure',inspect)
 figure.setAttribute('aria-label','Inspect workspace agent')
 figure.title='Inspect workspace agent'
 figure.setAttribute('aria-haspopup','dialog')
 const face=part('span','agent-face')
 const trace=svg('svg',{viewBox:'0 0 120 120','aria-hidden':'true'})
 trace.append(svg('path',{d:'M22 60H98 M60 22V98',stroke:'currentColor','stroke-width':2}))
 for(const r of [30,14])trace.append(svg('circle',{cx:60,cy:60,r,stroke:'currentColor','stroke-width':4,fill:r===14?'currentColor':'none'}))
 face.append(trace);figure.append(face)
 const activity=control('View agent activity','activity-link',inspect)
 activity.setAttribute('aria-haspopup','dialog')
 return {figure,activity}
}

// History stays in this tab. Keep only counters, stage times and the timestamp.
// A new identity or a memory change drops every previous check.
let owner,history=[],lastManual,view='graph',selected='overview',compact=false
export function clearAgentRuns(){
 history=[]
 owner=lastManual=undefined
 view='graph'
 selected='overview'
 compact=false
}
function svg(tag,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value)
 return el
}
function symbol(name){
 const icon=part('span','flow-symbol fs-'+name)
 icon.setAttribute('aria-hidden','true')
 return icon
}
function wires(){
 const layer=svg('svg',{viewBox:'0 0 1000 240',preserveAspectRatio:'none','aria-hidden':true,class:'flow-wires'})
 for(const [i,d] of ['M301 59H327C397 59 367 120 440 120H500','M301 181H327C397 181 367 120 440 120H500','M500 120H560C633 120 603 59 673 59H699','M500 120H560C633 120 603 181 673 181H699'].entries()){
  const group=svg('g',{class:'wire wire-'+i})
  for(const style of ['bed','lead','pulse'])group.append(svg('path',{d,class:style,fill:'none','vector-effect':'non-scaling-stroke',pathLength:100}))
  layer.append(group)
 }
 return layer
}
const when=time=>new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})
export const emptyUsage=()=>({calls:0,failed:0,interrupted:0,reported:0,input:0,output:0,elapsed:0,timed:0})
let usage=emptyUsage()
// Whitelist event types and public agent names. Never copy payloads, IDs,
// prompts, error strings, private notes, origins or provider credentials.
let transfers=[]
const channelLabels=new Map([['agent','Agent'],['model_call','Model'],['tool','Tool'],['tool_call','Tool'],['remote_call','Partner'],['run','Chat']])
function recordTransfer(event,trace){
 if(!['start','end'].includes(event.phase)||!channelLabels.has(event.kind))return
 // Specialist calls have a child agent span. Website reads may have only
 // a tool span, or a sandbox child. Report one start and end for each.
 if(event.kind==='tool'&&!event.tool?.startsWith('website_read_'))return
 if(event.kind==='tool_call'&&trace.spans.get(event.parent)?.tool===event.tool)return
 const mock=practiceRun(event,trace.spans)
 const name=networkName(event.tool)||networkName(event.agent)||channelLabels.get(event.kind)
 const state=event.phase==='start'?'Started':event.interrupted?'Stopped':event.status==='ok'?'Completed':'Failed'
 window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{
  name,status:state,duration:event.durationMs,detail:(mock?'Scripted ':'')+channelLabels.get(event.kind),
  input:event.usage?.prompt_tokens,output:event.usage?.completion_tokens
 }}))
 const elapsed=event.phase==='end'&&Number.isFinite(event.durationMs)?timing(event.durationMs):''
 const source=mock?'Practice':event.kind==='model_call'?'Provider':''
 transfers=[{time:Date.now(),name,kind:channelLabels.get(event.kind),state,elapsed,source},...transfers.slice(0,39)]
 const live=document.querySelector('#bot .call-state')
 if(live){
  live.hidden=false
  live.dataset.phase=state
  live.textContent=[source,name,state,elapsed].filter(Boolean).join(' · ')
 }
 document.querySelectorAll('.runtime-transfers').forEach(renderTransfers)
 document.querySelectorAll('.network-route').forEach(refreshRoutes)
}
function refreshRoutes(route){
 for(const b of route.querySelectorAll('[data-agent]')){
  const last=transfers.find(t=>t.name===networkName(b.dataset.agent))
  b.querySelector('small').textContent=last?[last.source,last.state].filter(Boolean).join(' · '):'Idle'
  b.classList.toggle('in-flight',last?.state==='Started')
 }
}
// Draw only the declared routes in the site's own public network. Selecting
// a node inspects the handoff without invoking a tool or submitting a prompt.
async function drawNetwork(host){
 const route=part('section','network-route')
 const title=part('h3','','Browser agent network')
 const note=part('p','','Reading the local network…')
 note.setAttribute('role','status')
 const tree=part('div','network-tree')
 route.append(title,tree,note)
 host.append(route)
 try{
  const response=await fetch('/build4real.network.json',{credentials:'omit'})
  if(!response.ok)throw Error()
  const {tools}=await response.json()
  if(!route.isConnected)return
  const routes=networkBranches(tools)
  function agent(key,children=[]){
   const el=control('','',()=>{
    for(const b of tree.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===el))
    const outgoing=children.map(networkName)
    const help=networkNodes.get(key).description
    note.textContent=help+(outgoing.length?' Uses '+outgoing.join(', ')+'.':'')
   })
   el.dataset.agent=key
   el.append(symbol(key.startsWith('website_')?'skills':'screen'),part('strong','',networkName(key)),part('small','','Idle'))
   return el
  }
  if(!routes.length)throw Error()
  tree.append(agent('navigator',routes.map(([id])=>id)))
  const branches=part('div','network-branches')
  for(const [name,children] of routes){
   const branch=part('div','network-branch')
   branch.append(agent(name,children))
   for(const tool of children)branch.append(agent(tool))
   branches.append(branch)
  }
  tree.append(branches)
  refreshRoutes(route)
  tree.querySelector('button').click()
 }catch{note.textContent='The network description is unavailable. Reload this view to try again.'}
}
function renderTransfers(box){
 box.replaceChildren()
 if(!transfers.length)box.append(part('p','','No chat traffic yet. Ask AI to search the public directory to see agent and tool calls here.'))
 for(const t of transfers){
  const row=part('div','transfer-row')
  row.append(part('time','',when(t.time)),part('strong','',t.name),part('span','',[t.source,t.state].filter(Boolean).join(' · ')),part('small','',t.elapsed||t.kind))
  box.append(row)
 }
}
export function accumulateUsage(stats,event){
 if(event.kind!=='model_call'||event.phase!=='end'||event.mock)return
 stats.calls++
 if(event.interrupted)stats.interrupted++
 else if(event.status!=='ok')stats.failed++
 if(Number.isFinite(event.durationMs)&&event.durationMs>=0){
  stats.elapsed+=event.durationMs
  stats.timed++
 }
 const input=event.usage?.prompt_tokens,output=event.usage?.completion_tokens
 if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9)){
  stats.reported++
  stats.input+=input
  stats.output+=output
 }
}
export function renderUsage(root){
 const {calls,failed,interrupted,reported,input,output,elapsed,timed}=usage
 const counts=part('div','usage-counts')
 for(const [label,value] of [['Calls',calls],['Input tokens',reported?input:'—'],['Output tokens',reported?output:'—'],['Avg. call',timed?Math.round(elapsed/timed)+' ms':'—']]){
  const cell=part('div','')
  cell.append(part('small','',label),part('strong','',typeof value==='number'?value.toLocaleString():value))
  counts.append(cell)
 }
 root.replaceChildren(part('strong','','Ask AI · Current chat'),counts,
  part('small','',calls?reported+' of '+calls+' calls reported tokens · '+timed+' timed · '+failed+' failed · '+interrupted+' interrupted':'No provider calls recorded. Practice runs are excluded.'))
}
export function watchChatUsage(trace){
 const live=part('span','call-state')
 live.hidden=true
 live.setAttribute('role','status')
 document.querySelector('#bot .bot-head')?.after(live)
 const refresh=()=>document.querySelectorAll('.chat-usage').forEach(renderUsage)
 trace.addEventListener('event',({detail})=>{
  recordTransfer(detail,trace)
  if(detail.kind!=='model_call'||detail.phase!=='end')return
  accumulateUsage(usage,detail)
  refresh()
 })
 return ()=>{
  live.hidden=true
  live.textContent=''
  transfers=[]
  document.querySelectorAll('.runtime-transfers').forEach(renderTransfers)
  document.querySelectorAll('.network-route').forEach(refreshRoutes)
  usage=emptyUsage()
  trace.events.length=0
  trace.spans.clear()
  refresh()
 }
}
function ticks(rows,openMap){
 const el=part('div','flow-bars')
 const max=Math.max(1,...rows.map(r=>r[1]))
 for(const [city,count] of rows.slice(0,3)){
  const row=control('','city-volume',()=>openMap('roles',[],{city,tool:'jobs'}))
  row.title='View '+(count===1?'role':'roles')+' on map'
  row.setAttribute('aria-haspopup','dialog')
  const meter=part('meter','')
  meter.min=0;meter.max=max;meter.value=count
  meter.setAttribute('aria-hidden','true')
  row.append(part('span','',city),' ',meter,part('b','',count))
  el.append(row)
 }
 return el
}
export function studio({candidateView,evaluations,skillCount,threadCount,sharedCount,connected,agent,rail,metrics,scope,manual,search,examples,runAgain,openMap,show,canMatch,paused,restricted,hasProfile,access,rankingOn,referralsOn,
 roles,picks,offers,pending,replies,setup,query,filtered,warning,library}){
 if(owner!==scope){
  const previous=['access','skills','profile'].includes(view)&&owner?.split('/')[0]===scope.split('/')[0]?view:null
  clearAgentRuns();owner=scope
  if(previous)view=previous
 }
 const counts=new Map()
 for(const r of roles)counts.set(r.city,(counts.get(r.city)||0)+1)
 const cities=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
 const active=rankingOn
 const personal=referralsOn
 const n=roles.length,eligible=metrics.at(-1).count
 const fresh={time:Date.now(),pending,offers,evaluations,metrics:metrics.map((m,i)=>({...m,skipped:i===1?!active:i===2?!personal:false}))}
 if(manual&&manual!==lastManual){
  lastManual=manual
  if(compact||['access','skills','setup','profile'].includes(view))view='runs'
  compact=false
  history=[fresh,...history.slice(0,7)]
  selected='overview'
 }
 const root=part('section','scout-studio')
 root.setAttribute('aria-label','Opportunity scout')
 const top=part('div','scout-top'),identity=part('div','scout-title')
 const heading=part('h2','')
 const toggle=control('Opportunity scout','scout-toggle',()=>setCompact(!compact))
 toggle.prepend(symbol('flow'))
 toggle.append(symbol('chevron'))
 heading.append(toggle)
 identity.append(heading,part('span','scout-flag',document.documentElement.hasAttribute('data-public-demo')?'Read-only demo':'Local demo'))
 const mode=part('div','scout-switch')
 mode.setAttribute('role','group')
 mode.setAttribute('aria-label','Scout view')
 const graphTab=control('Graph','',()=>{setCompact(false);switchView('graph')})
 const traceTab=control('Runs','',()=>{setCompact(false);switchView('runs')})
 graphTab.prepend(symbol('graph'));traceTab.prepend(symbol('runs'))
 const accessTab=control('Access','access-tab',()=>{setCompact(false);switchView('access')})
 accessTab.prepend(symbol('access'))
 const skillTab=control('Skills','skills-tab',()=>{setCompact(false);switchView('skills')})
 skillTab.prepend(symbol('skills'))
 const tabs={graph:graphTab,profile:control('Candidate','',()=>selectTab('profile')),
  messages:control('Messages','',()=>selectTab('messages')),runs:traceTab,
  evals:control('Evals','',()=>selectTab('evals')),skills:skillTab,access:accessTab,
  setup:control('AI setup','',()=>selectTab('setup'))}
 function selectTab(key){setCompact(false);switchView(key)}
 for(const [key,tab] of Object.entries(tabs)){
  tab.dataset.view=key
  tab.setAttribute('aria-controls','scout-details')
  mode.append(tab)
 }
 traceTab.title='Run logs, timings and token usage'
 tabs.messages.title='Agent communication and referral conversations'
 const run=control('Run scout','scout-run',async()=>{
  if(run.disabled)return
  run.disabled=true
  run.textContent='Checking…'
  root.setAttribute('aria-busy','true')
  signal.textContent='Refreshing the role index and referral snapshot…'
  try{await runAgain(root)}
  finally{
   if(root.isConnected){run.textContent='Run scout';run.prepend(symbol('play'));run.disabled=false;root.removeAttribute('aria-busy');signal.textContent='Refresh incomplete. Previous results kept.'}
  }
 })
 run.prepend(symbol('play'))
 run.title='Refresh local sources and rerun matching. No messages or applications are sent.'
 const signal=part('span','scout-signal',manual?'Scout refreshed at '+when(fresh.time):'Checked at '+when(fresh.time))
 signal.setAttribute('role','status')
 top.append(identity,signal,run)
 const grid=part('div','scout-grid'),canvas=part('div','flow-canvas'),inspector=part('section','flow-inspector')
 grid.id='scout-details'
 toggle.setAttribute('aria-controls',grid.id)
 function setCompact(enabled){
  compact=enabled
  root.classList.toggle('focus-mode',enabled)
  for(const [name,tab] of Object.entries(tabs))tab.setAttribute('aria-pressed',String(!enabled&&name===view))
  grid.hidden=enabled
  toggle.setAttribute('aria-expanded',String(!enabled))
  toggle.title=enabled?'Expand scout':'Collapse scout'
 }
 setCompact(compact)
 inspector.setAttribute('aria-label','Selected step')
 inspector.setAttribute('aria-live','polite')
 const board=part('div','flow-board'),timeline=part('div','flow-timeline')
 board.classList.toggle('no-offers',!hasProfile||restricted)
 board.classList.toggle('no-screening',!personal)
 const links=wires()
 links.append(svg('path',{d:'M500 29V211',class:'approval-line',stroke:'#9199df','stroke-width':1.5,'stroke-dasharray':'4 4','vector-effect':'non-scaling-stroke'}))
 board.append(links)
 const nodes=new Map()
 const state=paused?'Paused':!canMatch?'Set up preferences':restricted?'Restricted':'Off'
 const target=filtered??(active?picks.length:n)
 const actions=[
  ['feed','Role index',n+' listings','jobs'],
  ['offers','Member offers',restricted?'Restricted':hasProfile?offers+' available':'Profile required','members'],
  ['rank',filtered!=null?'Role search':active?'Job matches':'Job explorer',target+' roles','rank'],
  ['screen','Referral agent',personal?eligible+' matches':state,'screen']
 ]
 for(const [key,title,meta,icon] of actions){
  const item=control('','flow-node fn-'+key,()=>inspect(key))
  const name=part('span','fn-text')
  name.append(part('b','',title),part('span','',meta))
  item.append(symbol(icon),name,part('span','socket'))
  item.dataset.inactive=String((key==='screen'&&!personal)||(key==='offers'&&(!hasProfile||restricted)))
  item.setAttribute('aria-controls','scout-inspector')
  nodes.set(key,item)
  board.append(item)
 }
 const center=part('div','flow-core')
 center.append(agent.figure,part('span','core-name','Scout'))
 const candidate=control(hasProfile?'My profile':'Candidate','graph-candidate',()=>selectTab('profile'))
 const approval=control(pending?pending+' to review':'Approvals','graph-approval',()=>selectTab('messages'))
 board.append(candidate,center,approval)
 if(manual)board.classList.add('completed-run')
 inspector.id='scout-inspector'
 const caption=part('div','flow-caption')
 const total=fresh.metrics.reduce((sum,m)=>sum+(m.skipped?0:m.elapsed),0)
 const checks=evaluations.filter(([,status])=>status!==null)
 caption.append(part('span','scout-lamp'),part('span','',warning?'Check sources':manual?'Scout refreshed':paused?'Matching paused':'Local rules'),
  control(timing(total)+' compute','',()=>selectTab('runs')),
  control(checks.filter(([,ok])=>ok).length+'/'+checks.length+' checks passed','',()=>selectTab('evals')))
 canvas.append(board,caption,timeline)
 const extra=part('section','studio-detail')
 grid.append(canvas,inspector,access,library,extra)
 const command=part('div','scout-command')
 const prompt=part('div','desk-prompt')
 prompt.append(part('h2','',pending?'You have '+pending+' to review':active?'Explore your matches':'Find your next role'))
 command.append(prompt,search,examples)
 const market=part('article','market-rail')
 market.append(part('h2','','Top cities'),part('small','',n+' indexed roles across '+cities.length+' cities'),ticks(cities,openMap),control('Explore on map','market-open',()=>openMap('roles')))
 rail.append(market)
 root.append(top,mode,grid,command)
 function details(kicker,heading,info,label,click,extra){
  const tag=part('div','inspect-kicker')
  tag.append(symbol('focus'),part('span','',kicker))
  if(selected!=='overview'&&view==='graph'){
   const close=control('','inspector-back',()=>{const key=selected;inspect('overview');nodes.get(key)?.focus({preventScroll:true})})
   close.setAttribute('aria-label','Back to overview')
   close.append(symbol('close'));tag.append(close)
  }
  inspector.replaceChildren(tag,part('h3','',heading))
  if(info)inspector.append(part('p','',info))
  if(extra)inspector.append(extra)
  if(label){
   const action=control(label,'inspector-action',click)
   action.append(symbol('arrow'));inspector.append(action)
  }
 }
 function inspect(key){
  selected=key
  board.dataset.step=key
  for(const [id,node] of nodes)node.setAttribute('aria-pressed',String(id===key))
  const configure=hasProfile?'Manage preferences':'Set up profile'
  if(key==='feed'){
   details('Source','Role index',warning||'Source checks expire after 24 hours for job boards and seven days for employer pages. Confirm availability with the employer.','Open role map',()=>openMap('roles'))
  }else if(key==='offers'){
   details('Source','Member offers',restricted?'This profile cannot access referrals.':hasProfile?offers+' active offers from other members, excluding existing requests. Employer affiliation is unverified.':'A demo profile gives you access to member offers. Offers are anonymous until both people approve.',restricted?'':hasProfile?'View referrals':configure,hasProfile?()=>show('Matches'):setup)
  }else if(key==='rank'){
   if(filtered!=null)details('Search results',target+' indexed roles','The current search checks role titles, companies, skills and cities. Sample roles are counted separately.','Map this search',()=>openMap('filtered',query))
   else if(active)details('Job matching',picks.length+' job picks','Checked your skill and any stated experience range. Keyword matches rank first. Review unknown requirements on the employer site.','Review job picks',()=>show('Matches','My job picks'))
   else if(canMatch&&!paused)details('Job explorer','Job matching is off','You can still search and map public roles without using your profile.','Manage access',()=>accessTab.click())
   else details('Job explorer',n+' recent listings',paused?'Your personalized search is paused. You can still browse public roles.':'Browse indexed roles now, or add a skill and experience to rank them for you.',configure,setup)
  }else if(key==='screen'){
   if(!personal&&canMatch&&!paused&&!restricted)details('Screening','Referral checks are off','Existing requests, conversations and your own offers are still available.','Manage access',()=>accessTab.click())
   else details('Screening',personal?eligible+' eligible offers':state,restricted?'A reviewer restricted referrals for this profile.':personal?'Checked your keyword, experience and skill. Your project stays private until you approve a disclosure.':'Your agent needs active preferences to check eligibility. No request is sent automatically.',restricted?'':personal?'Explain criteria':configure,personal?()=>show('Matches','Explain matches'):setup)
  }else if(pending){
   details('Needs your review',pending+' pending',replies?replies+' questions have arrived. Review your saved evidence before sharing an answer.':'An introduction is waiting. Check the evidence before approving.','Review pending',()=>show('Inbox','Pending approvals'))
  }else if(personal&&eligible){
   details('Recommended next',eligible+(eligible===1?' referral match':' referral matches'),'Your criteria match available offers. Review the project and experience you would share before sending a request.','See eligible offers',()=>show('Matches'))
  }else if(active&&picks.length){
   details('Recommended next',picks.length+' job picks','Ranked across '+cities.length+' cities. Check your matches and see which requirements still need confirmation.','View job picks',()=>show('Matches','My job picks'))
  }else if(n){
   const summary=part('div','onboarding-steps')
   for(const [title,done,open] of [['Candidate profile',hasProfile,'profile'],['Skills & project evidence',!!skillCount,'skills'],['Matching permissions',active||personal,'access']]){
    const action=control(title,'',()=>selectTab(open))
    action.prepend(part('span',done?'done':'',done?'✓':''))
    action.append(symbol('note'))
    summary.append(action)
   }
   details('Market overview',canMatch?'Your personal scout':'Personalize Scout',n+' roles in '+cities.length+' cities. '+(canMatch?'Review your matching settings.':'Add your evidence to rank jobs and check referral fit.'),hasProfile?'Review preferences':'Set up profile',setup,summary)
  }else details('Source status','No fresh listings',warning||'No eligible sources in this snapshot. Check the directory for career pages.','Browse careers',()=>location.hash='startups')
 }
 function trace(){
  const menu=part('div','trace-menu')
  const choice=part('select','trace-history')
  choice.setAttribute('aria-label','Select a scout run')
  choice.add(new Option('Current check','0'))
  history.forEach((past,i)=>choice.add(new Option('Run '+(history.length-i)+' · '+when(past.time),String(i+1))))
  menu.append(symbol('clock'),choice,part('span','',history.length?history.length+' of 8 runs saved in this tab':'Run the scout to save a summary here.'))
  const steps=part('div','trace-steps')
  const results=['Fresh listings','Job picks','Referral matches']
  const rules=['Checked listing age against the source freshness limit. Confirm availability with the employer.',
   'Ranked listings using your saved preferences and available experience information.',
   'Compared your profile with member criteria. Sending a request still needs your approval.']
  const chat=part('section','chat-usage')
  renderUsage(chat)
  timeline.replaceChildren(menu,steps,chat)
  choice.onchange=()=>{
   const runs=[fresh,...history]
   const position=Number(choice.value)
   const snapshot=runs[position]
   const baseline=runs.slice(position+1).find(run=>run!==snapshot)
   const total=snapshot.metrics.reduce((sum,m)=>sum+(m.skipped?0:m.elapsed),0)
   steps.replaceChildren()
   let previous=0
   for(const [i,m] of snapshot.metrics.entries()){
    const stage=part('details','run-stage')
    const step=part('summary','trace-row')
    const track=svg('svg',{viewBox:'0 0 100 6',preserveAspectRatio:'none','aria-hidden':true})
    if(!m.skipped){
     const w=total?100*m.elapsed/total:0
     track.append(svg('rect',{x:Math.min(99,previous),y:0,width:Math.max(w,1),height:6,rx:1}))
     previous+=w
    }
    step.append(part('span','',m.label),track,part('span','',m.skipped?'Off':timing(m.elapsed)))
    const log=part('div','stage-log')
    log.append(part('strong','',results[i]+' · '+(m.skipped?'Skipped':m.count)))
    log.append(part('p','',m.skipped?'This check was inactive for this run. Review your profile and tool permissions under Access.':rules[i]))
    const past=baseline?.metrics[i]
    if(past&&!m.skipped&&!past.skipped){
     const delta=m.count-past.count
     log.append(part('small','',(delta>0?'+':'')+delta+' since saved run at '+when(baseline.time)))
    }
    stage.append(step,log)
    steps.append(stage)
   }
   const summary=part('dl','trace-results')
   for(const [i,m] of snapshot.metrics.entries())summary.append(part('dt','',results[i]),part('dd','',m.skipped?'Off':m.count))
   summary.append(part('dt','','Awaiting review'),part('dd','',snapshot.pending))
   details(choice.value==='0'?'Current check':'Saved summary',timing(total)+' in browser','Local rules only. No model tokens used.',null,null,summary)
  }
  choice.onchange()
 }
 function evaluationView(){
  const select=part('select','eval-history')
  select.setAttribute('aria-label','Evaluation snapshot')
  const body=part('div','evaluation-list')
  const runs=[fresh,...history]
  runs.forEach((r,i)=>select.add(new Option((i?'Saved run '+(history.length-i):'Current check')+' · '+when(r.time),String(i))))
  select.onchange=()=>{
   body.replaceChildren()
   for(const [label,ok,reason] of runs[Number(select.value)].evaluations){
    const row=part('div','evaluation')
    row.dataset.result=ok===null?'skip':ok?'pass':'fail'
    row.append(part('strong','',label),part('span','',ok===null?'No cases':ok?'Passed':'Failed'),part('p','',reason))
    body.append(row)
   }
  }
  select.onchange()
  extra.append(part('h3','','Rule evaluations'),select,part('p','','These checks test the current output against listing, matching and approval rules. They do not grade model responses.'),body)
 }
 function communicationView(){
  drawNetwork(extra)
  const local=part('section','handoff-log')
  local.append(part('h3','','Local data flow'),part('p','','Inputs and results for this check. These steps run inside your browser.'))
  const rows=[
   ['Role index','Scout',n+' indexed roles'],
   ['Scout','Job matching',active?picks.length+' picks':'Personalization off'],
   ['Member offers','Referral checks',personal?offers+' available':'Access inactive'],
   ['Referral checks','Your review',personal?eligible+' matches':'Skipped']
  ]
  for(const [source,dest,info] of rows){
   const row=part('div','handoff-line')
   row.append(part('strong','',source),symbol('arrow'),part('strong','',dest),part('small','',info))
   local.append(row)
  }
  local.append(part('h3','','Referral conversations'),part('p','',threadCount?
   threadCount+' requests · '+pending+' to review · '+replies+' questions · '+sharedCount+' shared answers · '+connected+' connected':
   'No referral requests yet. You review any answer before sharing. Both members approve before chat opens.'),
   control(threadCount?'Review inbox':'Find referrals','inspector-action',()=>show(threadCount?'Inbox':'Matches')))
  const chat=part('section','chat-stream')
  const events=part('div','runtime-transfers')
  events.setAttribute('role','log')
  events.setAttribute('aria-label','Current chat events')
  renderTransfers(events)
  chat.append(part('h3','','Ask AI activity'),part('p','','Current chat · Last 40 events. Message text and credentials are excluded.'),events,
   control('Open Ask AI','inspector-action',()=>document.getElementById('ask').click()))
  const stack=part('div','communications')
  stack.append(chat,local)
  extra.append(stack)
 }
 function setupView(){
  const local=part('section','model-route')
  local.append(symbol('jobs'),part('h3','','Private matching'),part('strong','','Browser rules'),part('p','','Scout checks your saved skills, project preferences and offers locally. No model key is needed.'),
   control('Review permissions','inspector-action',()=>selectTab('access')))
  const map=part('section','model-route')
  const planner=document.getElementById('planner')
  const list=part('div','provider-modes')
  list.setAttribute('role','group')
  list.setAttribute('aria-label','Map city search mode')
  const options=Array.from(planner.options)
  const labels={plan:'Local',scout:'Astra',openai:'OpenAI',gemini:'Gemini'}
  const routing=part('p','provider-note')
  for(const option of options){
   const b=control('','provider-option',()=>{
    if(option.disabled)return
    planner.value=option.value
    planner.dispatchEvent(new Event('change'))
    syncOptions()
   })
   b.append(part('strong','',labels[option.value]),part('small',''))
   list.append(b)
  }
  function syncOptions(){
   options.forEach((option,i)=>{
    const b=list.children[i]
    b.disabled=option.disabled
    b.setAttribute('aria-pressed',String(option.selected))
    b.querySelector('small').textContent=option.disabled?'Unavailable':option.value==='plan'?'No model':option.value==='scout'?'Job matching':'Compare'
   })
   routing.textContent=planner.value==='plan'?'City search stays local. No provider fees.':
    'Submitted city searches go to '+(planner.value==='gemini'?'Gemini':'OpenAI')+'. Charges may apply. Leave out personal information.'
  }
  list.addEventListener('availability',syncOptions)
  syncOptions()
  map.append(symbol('rank'),part('h3','','Map city search'),list,routing,
    control('Open city search','inspector-action',()=>{
     window.addEventListener('hashchange',()=>{
      if(document.body.dataset.screen!=='discover')return
      document.getElementById('pins-view').click()
      document.getElementById('scout-location').click()
      if(!document.getElementById('india-panel').hidden)document.getElementById('india-toggle').click()
      document.getElementById('city-query').focus()
     },{once:true})
     location.hash='discover'
   }))
  const chat=part('section','model-route')
  const bot=document.getElementById('bot')
  const status=part('strong','',document.getElementById('ready').textContent)
  chat.append(symbol('screen'),part('h3','','Ask AI'),status,
   part('p','','Chat uses separate settings. Review the provider and message before sending. Only enter keys in the settings form.'),
   control('Open model settings','inspector-action',()=>{
    document.getElementById('ask').click()
    const settings=bot.querySelector('.ns-settings')
    if(settings){settings.open=true;settings.querySelector('summary')?.focus();settings.scrollIntoView({block:'nearest'})}
   }))
  extra.append(local,map,chat)
 }
 function switchView(next){
  view=next
  const graph=next==='graph'
  root.dataset.view=view
  for(const [name,tab] of Object.entries(tabs))tab.setAttribute('aria-pressed',String(!compact&&view===name))
  access.hidden=view!=='access'
  library.hidden=view!=='skills'
  canvas.hidden=inspector.hidden=!graph&&view!=='runs'
  extra.hidden=!['profile','messages','evals','setup'].includes(view)
  extra.replaceChildren()
  if(view==='profile')extra.append(candidateView(selectTab))
  if(view==='messages')communicationView()
  if(view==='evals')evaluationView()
  if(view==='setup')setupView()
  if(canvas.hidden)return
  board.hidden=caption.hidden=!graph
  timeline.hidden=graph
  if(graph)inspect(selected)
  else trace()
 }
 switchView(view)
 setCompact(compact)
 return root
}
