import {traceCalls,recordedSteps,isDemo,networkBranches,networkNodes,networkName} from './mission-traces.js'
import {activityFeed} from './mission-activity.js'

const item=(type,text,cls='')=>{
 const el=document.createElement(type)
 el.className=cls
 if(text!=null)el.textContent=text
 return el
}
function button(text,run){
 const b=item('button',text)
 b.type='button'
 b.onclick=run
 return b
}
const millis=n=>Number.isFinite(n)?(n<1000?n.toFixed(1)+' ms':(n/1000).toFixed(2)+' s'):'—'
const when=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Time unavailable'
function group(status){
 if(/error|fail|cancel|stop|declin|block/i.test(status))return 'Attention'
 if(/running|pending|wait|start|review/i.test(status))return 'Started'
 if(/done|complete|pass|ok|success|finish|ready/i.test(status))return 'Completed'
 return 'Other'
}
const glyphs={
 navigator:'M12 2 22 8v8l-10 6-10-6V8z M2 8l10 6 10-6 M12 14v8 M7 5l10 6',
 matcher:'M3 7h4c5 0 5 10 10 10h4m-3-3 3 3-3 3M3 17h4c2 0 3-2 4-3M14 9c1-2 2-2 4-2h3m-3-3 3 3-3 3',
 directory_scout:'M3 17V6l6-3 6 3 6-3v11M9 3v15l-6 3v-4m12-11v4M19 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0m-1 2 4 4',
 website_read_open_tasks:'M8 5H4v16h16V5h-4M8 3h8v4H8zM8 14l3 3 5-6',
 website_read_directory:'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0M3 6v12a9 3 0 1 0 18 0V6M3 12a9 3 0 1 0 18 0',
 referral_guide:'M8 4h9a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-7l-6 4v-5a4 4 0 0 1-1-3V8a4 4 0 0 1 5-4M8 9h8m-8 4h4',
 project_lead:'M4 22V3m0 2q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
 website_read_referral_example:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1',
 website_read_project_brief:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6',
 website_confirm_sample_commitment:'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zM9 12l2 2 4-4',
 hackathon_board:'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
 clock:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 6v6l4 2',
 pulse:'M2 12h5l3-9 4 18 3-9h5',
 warning:'M12 3 2 20h20zM12 10v4m0 3v.1',
 human:'M16 8a4 4 0 1 0-8 0 4 4 0 1 0 8 0M4 21a8 7 0 0 1 12-6m0 4 2 2 4-5'
}
function svg(tag,attrs){
 const element=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value)
 return element
}
function icon(name){
 const g=svg('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':1.65,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true})
 g.append(svg('path',{d:glyphs[name]}))
 return g
}
function topology(context){
 const panel=item('section',null,'mc-network'),map=item('div',null,'mc-map'),info=item('div',null,'mc-info')
 const header=item('div',null,'mc-map-title'),status=item('span')
 header.append(item('h3','Agent network'),status)
 const cells=item('div',null,'mc-cells')
 const wide=svg('svg',{preserveAspectRatio:'none','aria-hidden':true})
 const compact=svg('svg',{preserveAspectRatio:'none','aria-hidden':true,class:'mc-compact'})
 const inspector=item('div')
 inspector.setAttribute('aria-live','polite')
 info.append(inspector,button('Inspect check ↓',()=>{
  const controls=panel.closest('.mission-view').querySelector('.mc-tools')
  const input=controls.querySelector('input')
  controls.querySelector('select').selectedIndex=0
  input.value=nodes.get(selected).check
  input.dispatchEvent(new Event('input'))
  input.focus()
 }))
 const legend=item('div',null,'mc-legend')
 legend.append(item('small','Configured route'),item('small','Practice call'),item('small','Observed call'))
 cells.append(wide,compact);map.append(header,cells,legend);panel.append(map,info)
 const nodes=new Map()
 let selected='navigator',manifest,network,calls=[]
 function add(id,parent,role,row,paths=[]){
  const {title,description}=networkNodes.get(id)
  const b=button('',()=>{selected=id;refresh()})
  b.dataset.node=id
  b.dataset.role=role
  if(row)b.style.setProperty('--mc-row',row)
  const state=item('small','Idle')
  b.append(icon(id),item('span',title),state)
  cells.append(b)
  const edges=paths.map(([layer,d])=>{
   const edge=svg('path',{d,fill:'none','vector-effect':'non-scaling-stroke'})
   layer.append(edge)
   return edge
  })
  nodes.set(id,{parent,title,description,role,b,state,edges,
   check:role==='specialist'?'Network definition':'Agent manifest'})
 }
 // One grid row per declared branch. Keep the same buttons at narrow widths
 // and switch the wires to the two-column layout with the entry above them.
 function layout(){
  const branches=networkBranches(network?.tools)
  const count=Math.max(1,branches.reduce((n,[,tools])=>n+Math.max(tools.length,1),0))
  cells.style.setProperty('--mc-branches',count)
  wide.setAttribute('viewBox','0 0 600 '+count*100)
  compact.setAttribute('viewBox','0 0 400 '+(count+1)*100)
  wide.replaceChildren()
  compact.replaceChildren()
  cells.replaceChildren(wide,compact)
  nodes.clear()
  add('navigator',null,'entry')
  const middle=count*50
  let index=0
  for(const [specialist,tools] of branches){
   const span=Math.max(tools.length,1)
   const y=index*100+span*50
   const turn=Math.sign(y-middle)*12
   const branch='M100 '+middle+' H188 q12 0 12 '+turn+' V'+(y-turn)+' q0 '+turn+' 12 '+turn+' H300'
   const stem='M200 50 H24 q-12 0 -12 12 V'+(y+88)+' q0 12 12 12 H100'
   add(specialist,'navigator','specialist',index+1,[[wide,branch],[compact,stem]])
   nodes.get(specialist).b.style.setProperty('--mc-span',span)
   for(const [offset,tool] of tools.entries()){
    const row=index+offset
    const to=row*100+50
    const role=tool==='website_confirm_sample_commitment'?'gate':!tool.startsWith('website_')?'peer':'action'
    add(tool,specialist,role,row+1,[
     [wide,'M300 '+y+' H400 V'+to+' H500'],
     [compact,'M100 '+(y+100)+' H200 V'+(to+100)+' H300']
    ])
   }
   index+=span
  }
  if(!nodes.has(selected))selected='navigator'
 }
 function refresh(){
  const tools=new Map((Array.isArray(network?.tools)?network.tools:[]).map(t=>[t?.name,t]))
  const ready=manifest!==undefined&&network!==undefined
  const valid=new Set()
  for(const [id,node] of nodes){
   const {parent,b,title,state,edges,role}=node
   const links=tools.get(parent)?.tools
   const linked=parent?valid.has(parent)&&Array.isArray(links)&&links.includes(id):
    Array.isArray(manifest?.networks)&&manifest.networks.some(n=>n?.front_man===id)
   const declared=role==='peer'
    ?Array.isArray(manifest?.linking?.imports)&&manifest.linking.imports.some(i=>i?.name===id)
    :(role==='action'||role==='gate')
     ?(tools.get(id)?.toolbox===id&&Array.isArray(manifest?.actions?.agentTools)&&
      manifest.actions.agentTools.includes(id.replace(/^website_/,'')))
     :tools.has(id)
   if((role==='peer'||tools.has(id))&&linked&&declared)valid.add(id)
   b.dataset.valid=ready?String(valid.has(id)):'pending'
   b.setAttribute('aria-pressed',selected===id)
   const event=calls.find(c=>c.to===title||c.from===title)
   state.textContent=event?(event.demo?'Practice · ':'')+event.status:ready&&!valid.has(id)?'Unavailable':'Idle'
   b.dataset.state=event?group(event.status):'Idle'
   b.setAttribute('aria-label',title+(!ready?', checking':valid.has(id)?', verified':', unverified')+', '+state.textContent)
   if(!parent)continue
   const route=calls.find(c=>c.from===networkName(parent)&&c.to===title)
   for(const edge of edges){
    edge.setAttribute('class',route?(route.demo?'practice':'observed'):'')
    edge.dataset.active=route?.status==='Running'
    edge.style.opacity=route||valid.has(id)?1:.25
   }
  }
  const total=Math.max(nodes.size,tools.size)
  status.textContent=ready?valid.size+' / '+total+' nodes verified':'Reading definitions…'
  status.dataset.incomplete=ready&&valid.size<total
  const {title,description,role,parent,check}=nodes.get(selected)
  const path={entry:'Entry agent',specialist:'Specialist',action:'Read-only action',gate:'Confirmation gate',peer:'Federated peer'}[role]
  const links=tools.get(selected)?.tools
  const hints=selected==='website_read_directory'?(context.roles?.length??0)+' roles · '+(context.events?.length??0)+' events':
   role==='gate'?'Requires explicit confirmation · Local session only':
   role==='peer'?'Public definition · '+(manifest?.linking?.imports?.find(i=>i.name===selected)?.url||'Ask before connecting'):
   role==='action'?'Sample data only':Array.isArray(links)?links.length+(links.length===1?' outgoing link':' outgoing links'):'No route found'
  const latest=context.runs.find(event=>event.name===check)
  const extra=latest?.duration!=null?' · '+millis(latest.duration)+' check':''
  const events=calls.filter(c=>c.to===title||c.from===title)
  const observed=events.filter(c=>!c.demo).length
  const activity=events.length?observed+' observed · '+(events.length-observed)+' practice':'No calls recorded'
  inspector.replaceChildren(item('small',parent?path+' · From '+networkName(parent):path),item('h3',title),item('p',description),
   item('code',!ready?'Checking…':valid.has(selected)?hints+extra:'Route unavailable'),item('small',activity))
  const last=events[0]
  if(last)inspector.append(item('small',[last.from===title?'Latest to '+last.to:'Latest from '+last.from,last.demo?'Practice':'Observed',last.status,
   last.duration!=null?millis(last.duration):''].filter(Boolean).join(' · ')))
 }
 layout();refresh()
 return {panel,observe(next){calls=next;refresh()},update(name,value){
  if(name==='Agent manifest')manifest=value
  if(name==='Network definition'){network=value;layout()}
  refresh()
 }}
}
const atTime=value=>Number.isFinite(value)?new Date(value).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—'

function communications(context,graph){
 const section=item('section',null,'mc-traffic')
 section.setAttribute('aria-label','Agent communications')
 const head=item('div',null,'mc-traffic-head'),tools=item('div',null,'mc-switch')
 const live=item('div',null,'mc-traffic-main'),demo=item('div',null,'mc-conversation')
 const state=item('span',null,'mc-count')
 const title=item('div',null,'mc-traffic-title')
 title.append(item('h3','Agent communications'),state)
 const observed=button('Trace',()=>switchMode(false))
 const example=button('Demo conversation',()=>switchMode(true))
 tools.append(observed,example)
 head.append(title,tools)
 const list=item('div',null,'mc-handoffs'),note=item('p')
 const actions=item('div',null,'mc-trace-actions')
 const showDemo=button('Run demo exchange',()=>{switchMode(true);play(0)})
 const follow=button('Pause updates',()=>{
  paused=!paused
  follow.textContent=paused?'Resume updates':'Pause updates'
  update()
 })
 const scope=item('select')
 scope.setAttribute('aria-label','Filter communication activity')
 for(const [value,label] of [['all','Calls and steps'],['calls','Runtime calls'],['provider','Provider calls'],['practice','Practice only'],['steps','Workflow steps'],['issues','Needs attention']])scope.add(new Option(label,value))
 scope.onchange=()=>{list.scrollTop=0;draw()}
 actions.append(scope,follow,showDemo)
 live.append(actions,note,list)
 const intro=item('p','Run a local exchange between two fictional agents. No model or member account is used.')
 const demoActions=item('div',null,'mc-trace-actions'),scenario=item('select')
 scenario.setAttribute('aria-label','Demo scenario')
 for(const [id,label] of [[0,'Testing a project'],[1,'Project ownership'],[9,'Missing evidence']])scenario.add(new Option(label,String(id)))
 const run=button('Run demo exchange',()=>play(Number(scenario.value)))
 const full=item('a','All 20 demo agents ↗')
 full.href='?demo=agents#referrals';full.target='_blank';full.rel='noopener'
 full.setAttribute('aria-label','Open all 20 demo agents in a new tab')
 const thread=item('div',null,'mc-dialogue')
 thread.setAttribute('role','status')
 demoActions.append(scenario,run,full)
 demo.append(intro,demoActions,thread)
 section.append(head,live,demo)
 let rows=[],calls=[],paused=false,version=0,source
 function switchMode(sample){
  live.hidden=sample;demo.hidden=!sample
  observed.setAttribute('aria-pressed',String(!sample))
  example.setAttribute('aria-pressed',String(sample))
  if(sample)run.focus({preventScroll:true})
  draw()
 }
 function draw(){
  if(!demo.hidden){state.textContent='Fictional demo';return}
  const running=calls.filter(c=>!c.demo&&c.status==='Running').length
  const real=calls.filter(c=>!c.demo).length
  state.textContent=paused?'Trace paused':running?running+' running':real?real+' observed':
   rows.some(r=>!r.demo)?'Recorded steps':rows.length?'Practice only':'Idle'
  const provider=r=>!r.demo&&r.channel==='Model call'
  const filtered=rows.filter(r=>scope.value==='all'||(scope.value==='calls'&&r.from)||
   (scope.value==='provider'&&provider(r))||(scope.value==='practice'&&r.demo)||
   (scope.value==='steps'&&!r.from)||(scope.value==='issues'&&group(r.status)==='Attention'))
  note.textContent=rows.length?'Newest first. Arrows show calls between agents and tools. Practice is separate from provider calls. Prompts and messages stay hidden.':'No calls or workflow steps yet. Run a Studio flow, use Ask AI or try a fictional exchange.'
  if(rows.length&&!filtered.length)note.textContent='No activity matches this filter. Select Calls and steps to see all activity.'
  list.replaceChildren()
  list.hidden=!filtered.length
  const shown=filtered.slice(0,50)
  if(filtered.length>shown.length)note.textContent+=' Showing 50 of '+filtered.length+'.'
  for(const row of shown){
   const line=item('div',null,'mc-transfer')
   const route=item('strong')
   if(row.from)route.append(item('b',row.from),item('span','→'),item('b',row.to))
   else route.textContent=row.name
   const label=item('small',provider(row)?'Provider call':(row.demo?'Practice · ':'')+row.channel)
   if(row.demo)label.className='mc-practice'
   const status=item('span',row.status,'mc-status')
   status.dataset.state=group(row.status)
   const time=item('time',atTime(row.at))
   line.append(time,route,label,status,item('code',row.duration>0?millis(row.duration):'—'))
   list.append(line)
  }
 }
 async function play(id){
  const ticket=++version
  const start=performance.now()
  scenario.value=String(id)
  run.disabled=scenario.disabled=showDemo.disabled=true
  thread.replaceChildren(item('p','Matching fictional profiles…'))
  try{
   const {sampleIntroduction}=await import('./referral-demo.js')
   const exchange=await sampleIntroduction(id)
   if(ticket!==version||!section.isConnected)return
   thread.replaceChildren()
   const {seeker,offer,messages,answer}=exchange
   for(const [name,text,time] of messages){
    const bubble=item('div',null,'mc-message')
    const sender=name===seeker.name
    bubble.dataset.side=sender?'seeker':'referrer'
    bubble.append(item('strong',name),item('small',(sender?'Seeker agent':'Referrer agent')+' · '+atTime(time)),item('p',text))
    thread.append(bubble)
   }
   const outcome=!offer?'No matching offer':answer?'Draft ready for review':'Stopped · Missing evidence'
   const footer=item('div',null,'mc-outcome')
   footer.append(item('strong',outcome),item('p',answer?'The reply stays private until the seeker approves sharing it.':'The agent cannot answer without a saved project note.'))
   thread.append(footer)
   context.emit({name:'Demo · Referral exchange',status:answer?'Completed':'Stopped',duration:performance.now()-start,
    detail:messages.length+' fictional messages · '+outcome})
  }catch{
   if(ticket===version)thread.replaceChildren(item('p','The demo could not load. Try running it again.'))
  }finally{
   if(ticket===version)run.disabled=scenario.disabled=showDemo.disabled=false
  }
 }
 function onTrace(event){
  if(event.detail?.phase==='start'||event.detail?.phase==='end')update()
 }
 function disconnect(){
  source?.removeEventListener?.('event',onTrace)
  source=null
  version++
 }
 function update(){
  const current=window.__nsweb?.trace
  if(current!==source){
   source?.removeEventListener?.('event',onTrace)
   source=current
   source?.addEventListener?.('event',onTrace)
  }
  const latest=traceCalls(current)
  graph.observe(latest)
  if(!paused){
   const newest=rows[0]?.at
   calls=latest
   rows=[...calls,...recordedSteps(context.runs)].sort((a,b)=>b.at-a.at)
   if(newest!==rows[0]?.at)list.scrollTop=0
   draw()
  }
  else state.textContent='Trace paused'
 }
 function reset(){
  version++;paused=false;follow.textContent='Pause updates'
  run.disabled=scenario.disabled=showDemo.disabled=false
  thread.replaceChildren();rows=[];calls=[];graph.observe([]);switchMode(false)
 }
 switchMode(false)
 return {section,update,reset,disconnect}
}

export function mountMission(root,context){
 const {data={},navigate,ask}=context
 const demo=document.documentElement.hasAttribute('data-public-demo')
 const box=item('div',null,'mission-view')
 root.replaceChildren(box)
 const top=item('div',null,'mc-top'),health=item('span')
 const graph=topology(context)
 const communication=communications(context,graph)
 health.setAttribute('role','status')
 const open=(text,hash)=>button(text,()=>navigate(hash))
 const probeButton=button('Run checks',async()=>{
  probeButton.disabled=true
  probeButton.textContent='Checking…'
  try{
   for(const [name,path,validate] of [
    ['Agent manifest','/agent-manifest.json',v=>Array.isArray(v?.networks)&&v.networks.length>0],
    ['Network definition','/build4real.network.json',v=>Array.isArray(v?.tools)&&v.tools.some(t=>t?.name==='navigator')],
    ['City index','/assets/hubs.json',v=>Array.isArray(v?.Hyderabad)],
    ['Skill dictionary','/assets/skill-terms.json',v=>typeof v?.python==='string']
   ]){
    if(signal.aborted)break
    const start=performance.now()
    let status='Error',detail='Connection failed or timed out'
    try{
     const response=await fetch(path,{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])})
     if(!response.ok)detail='HTTP '+response.status
     else{
      const body=await response.json()
      if(validate(body)){status='Passed';detail=path+' · Structure verified';graph.update(name,body)}
      else detail='Unexpected response format'
     }
    }catch{if(signal.aborted)break}
    if(status==='Error')graph.update(name,null)
    context.emit({name,status,detail,duration:performance.now()-start})
    if(name==='Network definition')graph.update()
   }
  }finally{probeButton.disabled=false;probeButton.textContent='Run checks'}
 })
 const controller=new AbortController()
 const signal=controller.signal
 const activity=activityFeed(context,signal)
 const guide=item('details',null,'mc-guide')
 guide.append(item('summary','Try the hackathon demo'),
  item('p','Open the agent room, choose Python and 30 minutes, then run a plan. Follow the agent handoffs and return here to inspect the calls. This practice run uses sample tasks and needs no API key.'),
  open('Open practice plan','#agent/plan'),button('View calls',()=>communication.section.scrollIntoView({block:'start'})))
 top.append(health,button('Session activity',()=>activity.scrollIntoView({block:'start'})),probeButton,open('Open studio →','#studio'))
 const strip=item('div',null,'mc-strip')
 const layout=item('div',null,'mc-layout'),timeline=item('section'),rail=item('aside')
 const tools=item('div',null,'mc-tools'),filter=item('select'),search=item('input')
 search.type='search';search.placeholder='Search activity'
 search.setAttribute('aria-label','Search execution history')
 filter.setAttribute('aria-label','Filter status')
 for(const status of ['All states','Completed','Started','Attention','Other'])filter.add(new Option(status))
 tools.append(search,filter)
 const list=item('div',null,'mc-list'),plot=item('div',null,'mc-plot'),desc=item('p')
 timeline.append(item('h3','Execution history'),desc,plot,tools,list)
 layout.append(timeline,rail)
 box.append(top,guide,graph.panel,communication.section,activity,strip,layout)
 let details=null,probe='Checking connection',snapshot=data.referrals
 function metric(label,value,detail){
  const cell=item('div')
  cell.append(item('span',label),item('strong',value),item('small',detail))
  cell.firstChild.prepend(icon(['pulse','clock','warning','human'][strip.childElementCount]))
  strip.append(cell)
 }
 function section(title){
  const panel=item('section')
  panel.append(item('h3',title));rail.append(panel)
  return panel
 }
 function row(host,label,value){
  const line=item('div',null,'mc-line')
  line.append(item('span',label),item('b',value));host.append(line)
 }
 function render(){
  if(!box.isConnected)return
  communication.update()
  const all=context.runs||[],measured=all.filter(r=>Number.isFinite(r.duration)&&r.duration>0&&group(r.status)!=='Started')
  const durations=measured.map(r=>r.duration).sort((a,b)=>a-b)
  const counts=label=>all.filter(r=>group(r.status)===label).length
  const requests=snapshot?.threads||[]
  const review=requests.filter(t=>!t.mine&&!t.peer&&!t.removed&&t.eligible!==false)
  const usage=all.filter(r=>!isDemo(r)&&(Number.isFinite(r.input)||Number.isFinite(r.output)))
  const sum=prop=>usage.reduce((n,r)=>n+(Number.isFinite(r[prop])?r[prop]:0),0)
  health.textContent=navigator.onLine?probe:'Offline · Last loaded records'
  strip.replaceChildren()
  metric('Events this tab',all.length,counts('Completed')+' completed · '+counts('Started')+' starts')
  metric('Median duration',millis(durations.length?(durations[Math.floor((durations.length-1)/2)]+durations[Math.floor(durations.length/2)])/2:null),durations.length+' timed events')
  metric('Needs attention',counts('Attention'),'Failed, stopped or declined')
  metric('Awaiting review',demo||!snapshot?'—':review.length,snapshot?'Referral requests':'No member session')
  desc.textContent='Latest 32 timed events, oldest first. Select a bar to inspect the event.'
  const timed=measured.slice(0,32).reverse()
  plot.replaceChildren()
  plot.hidden=desc.hidden=!timed.length
  const max=Math.max(.01,...timed.map(r=>r.duration))
  for(const run of timed){
   const b=button('',()=>{search.value='';filter.selectedIndex=0;details=run;display();list.querySelector('details[open]')?.scrollIntoView({block:'nearest'})})
   b.title=run.name+' · '+millis(run.duration)
   b.setAttribute('aria-label',b.title)
   b.dataset.state=group(run.status)
   const bar=item('span')
   bar.style.height=Math.max(6,100*run.duration/max)+'%'
   b.append(bar);plot.append(b)
  }
  plot.scrollLeft=plot.scrollWidth
  rail.replaceChildren()
  const action=section('Human review')
  action.append(item('p',snapshot?review.length+' requests need your decision. Both participants must approve before chat opens.':demo?'Try both sides of a fictional introduction. No member data is connected.':'Sign in through Workspace to review referral requests.'),open(demo?'Practice screening →':snapshot?'Review referrals →':'Open Workspace →',demo||snapshot?'#referrals':'#workspace'))
  const schedules=section('Scheduled agents')
  const jobs=Object.entries(snapshot?.schedules||{})
  for(const [name,s] of jobs){
   row(schedules,name==='jobs'?'Career scout':'Referral scout',s.active?'Scheduled':s.paused?'Paused':'Inactive')
   schedules.append(item('p',s.runs+' runs'+(s.active?' · Next '+when(s.next):'')))
  }
  if(!jobs.length)schedules.append(item('p',demo?'Schedules require the local server.':'No schedules configured for this profile.'))
  schedules.append(open('Workspace →','#workspace'))
  const costs=section('Model usage')
  row(costs,'Input tokens',usage.length?sum('input').toLocaleString():'—')
  row(costs,'Output tokens',usage.length?sum('output').toLocaleString():'—')
  row(costs,'Provider cost','Unreported')
  costs.append(item('p',usage.length?'Based on '+usage.length+' events reporting tokens.':'No token counts reported in this tab.'))
  const catalog=section('Available data')
  for(const [key,label] of [['roles','Roles'],['events','Events'],['projects','Projects']])row(catalog,label,context[key]?.length??'—')
  catalog.append(open('View sources →','#knowledge'))
  display()
 }
 function display(){
  list.replaceChildren()
  const query=search.value.trim().toLowerCase()
  const matches=(context.runs||[]).filter(r=>(!filter.selectedIndex||filter.value===group(r.status))&&[r.name,r.status,r.detail].join(' ').toLowerCase().includes(query))
  if(!matches.length){
   const blank=item('div',null,'mc-empty')
   if(context.runs?.length)blank.append(item('strong','No events match your filters.'),button('Clear filters',()=>{search.value='';filter.selectedIndex=0;display()}))
   else blank.append(item('strong','No events recorded yet'),item('p','Run checks to verify the agent network, city index and skill dictionary, or open Studio to trace a workflow. Activity stays in this tab.'),open('Build a workflow →','#studio'))
   list.append(blank)
  }
  for(const r of matches){
   const d=item('details'),head=item('summary'),badge=item('span',r.status||'Recorded','mc-status')
   badge.dataset.state=group(r.status)
   const name=isDemo(r)&&!/^(Demo|Practice) · /.test(r.name)?'Demo · '+r.name:r.name
   head.append(item('strong',name),badge,item('time',when(r.at)),item('code',r.duration>0?millis(r.duration):'—'))
   d.append(head,item('p',typeof r.detail==='string'&&r.detail?r.detail:'No additional details reported.'))
   d.open=r===details
   d.ontoggle=()=>{if(d.open)details=r;else if(details===r)details=null}
   list.append(d)
  }
 }
 search.oninput=filter.onchange=display
 async function check(){
  if(document.hidden||!box.isConnected)return
  const start=performance.now()
  try{
   const res=await fetch(demo?'/agent-manifest.json':'/api/referrals',{cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])})
   if(!res.ok)throw Error()
   const result=await res.json()
   if(!demo)snapshot=result
   probe=(demo?'Static demo · Manifest':'Local server')+' reachable · '+millis(performance.now()-start)
  }catch{if(!demo)snapshot=null;probe=demo?'Manifest unavailable':'Server unavailable'}
  render()
 }
 const timer=setInterval(check,30000)
 const dispose=()=>{clearInterval(timer);controller.abort();observer.disconnect();communication.disconnect()}
 const observer=new MutationObserver(()=>{if(!box.isConnected)dispose()})
 observer.observe(root,{childList:true})
 for(const event of ['b4r:run','offline'])window.addEventListener(event,render,{signal})
 window.addEventListener('b4r:clear-drafts',()=>{snapshot=null;details=null;communication.reset();display()},{signal})
 window.addEventListener('online',check,{signal})
 document.addEventListener('visibilitychange',check,{signal})
 render();check();probeButton.click()
 return dispose
}
