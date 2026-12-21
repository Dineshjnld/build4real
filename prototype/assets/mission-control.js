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
 const lines=svg('svg',{viewBox:'0 0 600 140',preserveAspectRatio:'none','aria-hidden':true})
 const inspector=item('div')
 info.append(inspector,button('Inspect check ↓',()=>{
  const controls=panel.closest('.mission-view').querySelector('.mc-tools')
  const input=controls.querySelector('input')
  controls.querySelector('select').selectedIndex=0
  input.value=selected===1||selected===2?'Network definition':'Agent manifest'
  input.dispatchEvent(new Event('input'))
  input.focus()
 }))
 cells.append(lines);map.append(header,cells);panel.append(map,info)
 const nodes=[
  ['navigator','Navigator','Routes your question to a specialist.'],
  ['directory_scout','Directory scout','Finds companies, roles and upcoming events by city.'],
  ['matcher','Task matcher','Filters fictional tasks by skill and available time.'],
  ['website_read_directory','Read directory','Reads public employer, role and event indexes.'],
  ['website_read_open_tasks','Read tasks','Reads the current sample task board.']
 ]
 const edges=['M100 70 C230 70 170 35 300 35','M100 70 C230 70 170 105 300 105','M300 35 H500','M300 105 H500']
 let selected=0,manifest,network
 const buttons=nodes.map(([name,title],i)=>{
  const b=button('',()=>{selected=i;refresh()})
  b.append(icon(name),item('span',title))
  b.style.gridArea=['1/1/3/2','1/2','2/2','1/3','2/3'][i]
  if(i){
   const p=svg('path',{d:edges[i-1],fill:'none',stroke:'#97a9ed','stroke-width':1.7,'stroke-dasharray':'5 4','vector-effect':'non-scaling-stroke'})
   lines.append(p)
  }
  cells.append(b);return b
 })
 function refresh(){
  const tools=Array.isArray(network?.tools)?network.tools:[]
  const ok=nodes.map(([id],i)=>{
   if(!tools.some(t=>t?.name===id))return false
   if(!i)return manifest?.networks?.some?.(n=>n?.front_man===id)
   const parent=nodes[i>2?i-2:0][0]
   const next=tools.find(t=>t?.name===parent)?.tools
   return Array.isArray(next)&&next.includes(id)&&(i<3||manifest?.actions?.agentTools?.includes?.(id.slice(8)))
  })
  const ready=manifest!==undefined&&network!==undefined
  status.textContent=ready?ok.filter(Boolean).length+' / 5 nodes verified':'Reading definitions…'
  buttons.forEach((b,i)=>{
   b.dataset.valid=ready?String(!!ok[i]):'pending'
   b.setAttribute('aria-pressed',selected===i)
   b.setAttribute('aria-label',nodes[i][1]+(!ready?', checking':ok[i]?', verified':', unavailable'))
   if(i)lines.children[i-1].style.opacity=ok[i]?1:.2
  })
  const [name,title,desc]=nodes[selected]
  const route=tools.find(t=>t?.name===name)
  const path=selected>2?'Read-only action':selected?'Specialist':'Entry agent'
  const hints=selected===3?(context.roles?.length??0)+' roles · '+(context.events?.length??0)+' events':
   selected===4?'Sample data only':Array.isArray(route?.tools)?route.tools.length+' outgoing links':'No route found'
  const latest=context.runs.find(event=>event.name===(selected===1||selected===2?'Network definition':'Agent manifest'))
  const extra=latest?.duration!=null?' · '+millis(latest.duration)+' check':''
  inspector.replaceChildren(item('small',path),item('h3',title),item('p',desc),item('code',!ready?'Checking…':ok[selected]?hints+extra:'Route unavailable'))
 }
 refresh()
 return {panel,update(name,value){
  if(name==='Agent manifest')manifest=value
  if(name==='Network definition')network=value
  refresh()
 }}
}
export function mountMission(root,context){
 const {data={},navigate,ask}=context
 const demo=document.documentElement.hasAttribute('data-public-demo')
 const box=item('div',null,'mission-view')
 root.replaceChildren(box)
 const top=item('div',null,'mc-top'),health=item('span')
 const graph=topology(context)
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
 top.append(health,probeButton,button('Ask AI',ask),open('Open studio →','#studio'))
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
 box.append(top,graph.panel,strip,layout)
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
  const all=context.runs||[],measured=all.filter(r=>Number.isFinite(r.duration)&&group(r.status)!=='Started')
  const durations=measured.map(r=>r.duration).sort((a,b)=>a-b)
  const counts=label=>all.filter(r=>group(r.status)===label).length
  const requests=snapshot?.threads||[]
  const review=requests.filter(t=>!t.mine&&!t.peer&&!t.removed&&t.eligible!==false)
  const usage=all.filter(r=>Number.isFinite(r.input)||Number.isFinite(r.output))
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
   head.append(item('strong',r.name),badge,item('time',when(r.at)),item('code',millis(r.duration)))
   d.append(head,item('p',typeof r.detail==='string'&&r.detail?r.detail:'No additional details reported.'))
   d.open=r===details
   d.ontoggle=()=>{if(d.open)details=r;else if(details===r)details=null}
   list.append(d)
  }
 }
 search.oninput=filter.onchange=display
 const controller=new AbortController()
 const signal=controller.signal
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
 const dispose=()=>{clearInterval(timer);controller.abort();observer.disconnect()}
 const observer=new MutationObserver(()=>{if(!box.isConnected)dispose()})
 observer.observe(root,{childList:true})
 for(const event of ['b4r:run','offline'])window.addEventListener(event,render,{signal})
 window.addEventListener('online',check,{signal})
 document.addEventListener('visibilitychange',check,{signal})
 render();check();probeButton.click()
 return dispose
}
