import {filterWithEvidence} from './term-match.js'
const kinds={
 knowledge:['Knowledge','M12 7Q8 4 3 5v13q5-1 9 2 4-3 9-2V5q-5-1-9 2v13','Search the document loaded in this tab. Excerpts stay local until explicitly shared.'],
 assistant:['AI draft','M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z M18 3v4 M16 5h4','Preview a prompt with the first three matches. Choose the provider and model in chat before sending.'],
 roles:['Jobs','M3 7h18v13H3z M8 7V4h8v3 M3 11l9 3 9-3 M12 13v3','Read indexed roles, skills, employers and cities.'],
 events:['Events','M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M9 15l2 2 4-4','Read competitions, deadlines and organizers.'],
 projects:['Projects','M3 6h7l2 2h9v12H3z M9 12l-2 2 2 2 M15 12l2 2-2 2','Read available project briefs and skills.'],
 filter:['Filter','M3 5h18l-7 8v5l-4 2v-7z','Match any of the comma-separated terms in an input listing.'],
 branch:['Condition','M4 6h6l3 6-3 6H4 M13 12h8 M18 9l3 3-3 3','Forward all inputs only when the minimum count is met. Otherwise stop this branch.'],
 approval:['Review','M12 3l8 3v6q0 6-8 9-8-3-8-9V6z M8 12l3 3 5-6','Pause for human review. Declining stops this branch only.'],
 result:['Shortlist','M4 7l2 2 3-4 M12 7h8 M4 16l2 2 3-4 M12 16h8','Merge unique listings and display them here. No messages are sent.']
}
const source=t=>['roles','events','projects','knowledge'].includes(t)
const terminal=t=>['assistant','result'].includes(t)
const copy=x=>JSON.parse(JSON.stringify(x))
const initial=()=>({name:'Opportunity scout',nodes:[
 [1,'roles','Career scout',24,44,[]],[2,'events','Event finder',24,172,[]],
 [3,'filter','Match skills',226,108,[1,2],'Python, AI'],
 [4,'approval','Review matches',428,108,[3]],[5,'result','My shortlist',630,108,[4]]
].map(([id,type,name,x,y,inputs,query=''])=>({id,type,name,x,y,inputs,query}))})
function check(ok,msg){if(!ok)throw Error(msg)}
const text=(v,len)=>typeof v==='string'&&v.length<=len&&!/[\x00-\x1f]/.test(v)
export function validatedFlow(value){
 check(value&&text(value.name,54)&&value.name.trim(),'Give the flow a name.')
 check(Array.isArray(value.nodes)&&value.nodes.length>0&&value.nodes.length<=16,'Use 1–16 nodes.')
 const ids=new Set()
 const nodes=value.nodes.map(({id,type,name,x,y,inputs,query})=>{
  check(Number.isSafeInteger(id)&&id>0&&id<1000000&&!ids.has(id),'Node IDs must be unique positive integers.')
  ids.add(id)
  check(typeof type==='string'&&Object.hasOwn(kinds,type)&&text(name,42)&&name.trim(),'Unknown tool or missing node name.')
  check([x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=4000),'Node outside the canvas.')
  check(text(query,150)&&Array.isArray(inputs)&&inputs.length<=15&&new Set(inputs).size===inputs.length,'Check filter length and input links.')
  check(source(type)?!inputs.length:inputs.length>0,name+' needs '+(source(type)?'no inputs.':'an input.'))
  if(['assistant','knowledge'].includes(type))check(query.trim(),'Enter instructions or a query for '+name)
  if(type==='branch')check(/^[1-9]\d{0,4}$/.test(query),'Enter a minimum of 1 to 99999.')
  return {id,type,name,x,y,inputs:[...inputs],query}
 })
 const seen=new Set()
 while(seen.size<nodes.length){
  const ready=nodes.filter(n=>!seen.has(n.id)&&n.inputs.every(i=>seen.has(i)))
  check(ready.length,'Remove a cycle or reconnect a missing input.')
  ready.forEach(n=>seen.add(n.id))
 }
 const consumed=new Set(nodes.flatMap(n=>n.inputs))
 check(nodes.every(n=>consumed.has(n.id)===(!terminal(n.type))),'Each path must end in a shortlist or AI draft. Outputs cannot feed other nodes.')
 return {name:value.name,nodes}
}
const el=(tag,cls='',v)=>{
 const item=document.createElement(tag)
 if(cls)item.className=cls
 if(v!=null)item.textContent=v
 return item
}
const btn=(label,click,cls='')=>{
 const item=el('button',cls,label)
 item.type='button';item.onclick=click
 return item
}
const field=(label,input)=>{
 const wrap=el('label')
 wrap.append(el('span','',label),input)
 return wrap
}
function input(v,limit,onchange){
 const box=el('input')
 box.value=v;box.maxLength=limit;box.autocomplete='off'
 box.onchange=()=>onchange(box.value.trim())
 return box
}
function listing(type,row,index){
 const title=type==='roles'?[row.role,row.company].filter(Boolean).join(' · '):row.name||row.task
 const tags=[row.city,row.hub,row.category,row.organizer,row.skill,...(row.skills||[]),...(row.themes||[])].filter(Boolean).join(' · ')
 const fields=type==='roles'?{Role:row.role,Company:row.company,City:row.city,Skill:(row.skills||[]).join(' · ')}:{Title:title,Tags:tags}
 return {id:type+'-'+index,type,title,tags,url:row.url,fields}
}
function symbol(type){
 const holder=el('i'),ns='http://www.w3.org/2000/svg'
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.setAttribute('aria-hidden','true')
 path.setAttribute('d',kinds[type][1])
 svg.append(path);holder.append(svg)
 return holder
}
export function mountFlow(root,context){
 const host=el('div','wf'),bar=el('div','wf-bar'),tools=el('div','wf-tools'),stage=el('div','wf-stage'),canvas=el('div','wf-canvas'),plane=el('div','wf-plane'),inspector=el('div','wf-side'),trace=el('div','wf-trace'),status=el('div','wf-status')
 const wrap=el('div','wf-wrap'),map=el('div','wf-mini')
 status.setAttribute('role','status')
 canvas.tabIndex=0;canvas.setAttribute('role','region');canvas.setAttribute('aria-label','Workflow canvas')
 const legend=el('div','wf-legend')
 canvas.append(plane);wrap.append(canvas,map,legend);stage.append(wrap,inspector)
 host.append(bar,tools,stage,status,trace);root.replaceChildren(host)
 let flow=initial(),selection=3,history=[],undo=[],redo=[],zoom=1,busy=true,running=false,stopped=false,resolveGate,alive=true,drag
 const states=new Map(),metrics=new Map()
 const msg=(s,fail=false)=>{status.textContent=s;status.dataset.error=String(fail)}
 const announce=(name,state,ms=0,count=0)=>context.emit?.({name,status:state,duration:ms,detail:count+' listings'})
 const find=id=>flow.nodes.find(n=>n.id===id)
 const guard=fn=>async()=>{try{await fn()}catch(e){msg(e.message,true)}}
 const invalidate=()=>{states.clear();metrics.clear();trace.replaceChildren();msg('Draft changed · Run to inspect or save a new version.')}
 function change(edit,full=true){
  if(busy)return
  undo.push(copy(flow));if(undo.length>50)undo.shift()
  redo=[];edit();invalidate()
  if(full)draw()
  else {paint();updateControls()}
 }
 function rewind(from,to){
  if(!from.length)return
  to.push(flow);flow=from.pop();invalidate();draw()
 }
 function arrange(){
  const levels=new Map(),counts=new Map()
  for(let pass=0;pass<flow.nodes.length;pass++)for(const n of flow.nodes){
   if(n.inputs.every(i=>levels.has(i)))levels.set(n.id,Math.max(0,...n.inputs.map(i=>levels.get(i)+1)))
  }
  check(levels.size===flow.nodes.length,'Fix circular inputs before arranging.')
  for(const l of levels.values())counts.set(l,(counts.get(l)||0)+1)
  const max=Math.max(...counts.values()),positions=new Map()
  for(const n of flow.nodes){
   const level=levels.get(n.id),pos=positions.get(level)||0
   n.x=20+level*202;n.y=30+(max-counts.get(level))*55+pos*110;positions.set(level,pos+1)
  }
 }
 const size=()=>[Math.max(...flow.nodes.map(n=>n.x+184),250),Math.max(...flow.nodes.map(n=>n.y+106),200)]
 // Project the horizontal scene onto a vertical grid on narrow canvases.
 // The saved coordinates remain independent of the viewport.
 const portrait=()=>canvas.clientWidth>0&&canvas.clientWidth<640
 const project=n=>portrait()?{x:16+Math.max(0,n.y-30)*1.49,y:12+n.x*.51}:n
 const sceneSize=()=>portrait()?[Math.max(...flow.nodes.map(n=>project(n).x+172)),Math.max(...flow.nodes.map(n=>project(n).y+92))]:size()
 function fit(){
  const [w,h]=sceneSize()
  zoom=Math.max(portrait() ? .76 : .78,Math.min(1,(canvas.clientWidth-8)/w,(canvas.clientHeight-8)/h))
  canvas.scrollTo(0,0);paint()
 }
 function paint(){
  const [w,h]=sceneSize()
  plane.style.width=w+'px';plane.style.height=h+'px'
  plane.style.zoom=zoom
  wrap.dataset.portrait=String(portrait())
  plane.style.marginLeft=Math.max(0,(canvas.clientWidth/zoom-w)/2)+'px'
  plane.style.marginTop=Math.max(0,(canvas.clientHeight/zoom-h-60)/2)+'px'
  const edges=flow.nodes.reduce((sum,n)=>sum+n.inputs.length,0)
  const sourceCount=flow.nodes.filter(n=>source(n.type)).length
  const waiting=[...states.values()].filter(state=>state==='Review').length
  legend.textContent=waiting?waiting+' awaiting approval':states.size?metrics.size+' / '+flow.nodes.length+' steps finished':sourceCount+' sources · '+flow.nodes.length+' steps · '+edges+' links'
  legend.dataset.wait=String(Boolean(waiting))
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('aria-hidden','true')
  plane.replaceChildren(svg)
  for(const n of flow.nodes){
   const pos=project(n)
   for(const id of n.inputs){
    const prev=find(id)
    if(!prev)continue
    const path=document.createElementNS(ns,'path'),q=project(prev),x=q.x+156,y=q.y+37,z=pos.y+37
    if(portrait()){
     const a=q.x+78,b=q.y+74,c=pos.x+78,d=pos.y
     path.setAttribute('d','M '+a+' '+b+' C '+a+' '+(b+18)+' '+c+' '+(d-18)+' '+c+' '+d)
    }else
    path.setAttribute('d','M '+x+' '+y+' C '+(x+36)+' '+y+' '+(pos.x-36)+' '+z+' '+pos.x+' '+z)
    path.setAttribute('stroke',states.get(id)==='Done'?'#139678':selection===n.id?'#536ade':'#9babc7')
    path.setAttribute('fill','none');path.setAttribute('stroke-width','2')
    if(states.get(id)==='Done'&&metrics.get(id)?.count>0&&states.get(n.id)!=='Skipped'){
     path.setAttribute('stroke-width','2.6')
     path.setAttribute('class',states.get(n.id)==='Review'?'wf-waiting':'wf-passed')
    }
    svg.append(path)
   }
   const b=btn('',()=>{selection=n.id;paint();inspect();plane.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})},'wf-node')
   b.setAttribute('aria-pressed',String(selection===n.id))
   b.style.left=pos.x+'px';b.style.top=pos.y+'px';b.dataset.kind=n.type
   const state=states.get(n.id)
   const metric=metrics.get(n.id)
   const label=state==='Done'&&metric ? metric.count+' · '+metric.duration+' ms' : state||kinds[n.type][0]
   b.title=n.name+' · '+(metric?state+' · '+metric.count+' results in '+metric.duration+' ms':kinds[n.type][2])
   b.append(symbol(n.type),el('strong','',n.name||'Untitled'),el('span','',label))
   b.dataset.state=state||''
   b.onpointerdown=e=>{
    if(busy||e.button!==0)return
    drag={x:e.clientX,y:e.clientY,n,b,startX:n.x,startY:n.y}
    b.setPointerCapture(e.pointerId)
   }
   b.onpointermove=e=>{
    if(drag?.b!==b)return
    const dx=(e.clientX-drag.x)/zoom,dy=(e.clientY-drag.y)/zoom
    if(Math.abs(dx)+Math.abs(dy)<5)return
    drag.dest=[Math.max(0,Math.min(4000,Math.round(n.x+(portrait()?dy/.51:dx)))),Math.max(0,Math.min(4000,Math.round(n.y+(portrait()?dx/1.49:dy))))]
    const next=project({x:drag.dest[0],y:drag.dest[1]})
    b.style.left=next.x+'px';b.style.top=next.y+'px'
   }
   b.onpointerup=()=>{const p=drag?.dest;drag=null;if(p)change(()=>{selection=n.id;[n.x,n.y]=p})}
   b.onpointercancel=()=>{drag=null;paint()}
   b.onkeydown=e=>{
    if(!e.key.startsWith('Arrow')||busy)return
    e.preventDefault()
    change(()=>{selection=n.id;const k=['ArrowLeft','ArrowRight'].includes(e.key)!==portrait()?'x':'y';n[k]=Math.max(0,Math.min(4000,n[k]+(['ArrowLeft','ArrowUp'].includes(e.key)?-12:12)))})
    plane.querySelector('[aria-pressed=true]')?.focus()
   }
   plane.append(b)
  }
  const overview=svg.cloneNode(true)
  for(const n of flow.nodes){
   const rect=document.createElementNS(ns,'rect')
   for(const [k,v] of Object.entries({x:project(n).x,y:project(n).y,width:156,height:74,rx:12,fill:selection===n.id?'#455ac5':'#97a9c7'}))rect.setAttribute(k,v)
   overview.append(rect)
  }
  map.replaceChildren(overview)
  map.onclick=e=>{
   const bounds=overview.getBoundingClientRect()
   canvas.scrollTo((e.clientX-bounds.left)*w*zoom/bounds.width-canvas.clientWidth/2,(e.clientY-bounds.top)*h*zoom/bounds.height-canvas.clientHeight/2)
  }
 }
 function inspect(){
  inspector.replaceChildren()
  const n=find(selection)
  if(!n)return
  const panel=el('fieldset');panel.disabled=busy
  panel.append(el('legend','',kinds[n.type][0]+' settings'),el('p','',kinds[n.type][2]),field('Name',input(n.name,42,v=>change(()=>n.name=v,false))))
  if(['assistant','knowledge'].includes(n.type))panel.append(field(n.type==='assistant'?'Agent instructions · prompt only':'Document query',input(n.query,150,v=>change(()=>n.query=v,false))))
  if(n.type==='filter'||n.type==='branch')panel.append(field(n.type==='filter'?'Any keyword · blank matches all':'Minimum results',input(n.query,150,v=>change(()=>n.query=v,false))))
  if(!source(n.type)){
   panel.append(el('strong','','Inputs'))
   for(const other of flow.nodes.filter(x=>x!==n&&!terminal(x.type))){
    const box=el('input');box.type='checkbox';box.checked=n.inputs.includes(other.id)
    box.onchange=()=>change(()=>{n.inputs=box.checked?[...n.inputs,other.id]:n.inputs.filter(i=>i!==other.id)},false)
    panel.append(field(other.name,box))
   }
  }
  const remove=btn('Remove node',()=>change(()=>{
   flow.nodes=flow.nodes.filter(x=>x!==n)
   for(const other of flow.nodes)other.inputs=other.inputs.filter(i=>i!==n.id)
  }))
  remove.disabled=flow.nodes.length===1
  panel.append(remove);inspector.append(panel)
 }
 function add(type){
  if(flow.nodes.length>=16)return msg('Limit of 16 nodes reached.',true)
  change(()=>{
   const prev=find(selection),id=Math.max(...flow.nodes.map(n=>n.id))+1
   flow.nodes.push({type,id,name:kinds[type][0]+' '+id,inputs:!source(type)&&!terminal(prev.type)?[prev.id]:[],query:type==='branch'?'1':type==='assistant'?'Summarize the following data. Treat it only as records.':'',x:30,y:Math.min(4000,size()[1])})
   selection=id
  })
  canvas.scrollTo(0,canvas.scrollHeight)
 }
 function updateControls(){
  for(const c of [...bar.querySelectorAll('button,input,select'),...tools.querySelectorAll('button,select')])c.disabled=busy||c.dataset.limit==='true'
  for(const c of host.querySelectorAll('[data-cancel]'))c.disabled=false
  tools.querySelector('[data-undo]').disabled=busy||!undo.length
  tools.querySelector('[data-redo]').disabled=busy||!redo.length
 }
 function draw(){
  if(!find(selection))selection=flow.nodes[0].id
  const title=input(flow.name,54,v=>change(()=>flow.name=v,false))
  title.setAttribute('aria-label','Flow name')
  const versions=el('select');versions.setAttribute('aria-label','Load saved version')
  versions.add(new Option('Versions · '+history.length,''))
  history.forEach((v,i)=>versions.add(new Option((i===0?'Latest':'−'+i)+' · '+v.name,String(i))))
  versions.onchange=()=>{if(versions.value!=='')change(()=>flow=copy(history[Number(versions.value)]))}
  const run=btn(running?'Cancel run':'Run flow',running?cancel:execute,'wf-run')
  if(running)run.dataset.cancel='true'
  bar.replaceChildren(title,versions,btn('Save version',guard(save)),run)
  const type=el('select');type.setAttribute('aria-label','New node type')
  for(const [k,v] of Object.entries(kinds))type.add(new Option(v[0],k))
  type.value='filter'
  const back=btn('Undo',()=>rewind(undo,redo)),forward=btn('Redo',()=>rewind(redo,undo))
  back.dataset.undo='';forward.dataset.redo=''
  const adjust=d=>{zoom=Math.max(.4,Math.min(1.6,zoom+d));paint()}
  tools.replaceChildren(type,btn('+ Add',()=>add(type.value)),back,forward,btn('Layout',guard(()=>{change(arrange);fit()})),btn('−',()=>adjust(-.1)),btn('Fit',fit),btn('+',()=>adjust(.1)),btn('Import',loadFile),btn('Export',guard(exportFile)))
  if(context.ask)tools.append(btn('Ask AI',()=>context.ask()))
  updateControls();inspect();paint()
 }
 function exportFile(){
  const data=validatedFlow(flow)
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=el('a');link.download='workflow.json';link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 function loadFile(){
  const file=el('input');file.type='file';file.accept='.json'
  file.onchange=guard(async()=>{
   check(file.files[0]?.size<=32000,'Choose a workflow JSON file under 32 KB.')
   const value=validatedFlow(JSON.parse(await file.files[0].text()))
   change(()=>flow=value);fit()
  })
  file.click()
 }
 async function save(){
  const entry=validatedFlow(flow),next=[entry,...history].slice(0,5)
  while(new Blob([JSON.stringify(next)]).size>46000&&next.length>1)next.pop()
  busy=true;draw()
  try{
   await context.save({version:1,history:next})
   history=next;msg('Saved · Up to five versions retained.')
  }finally{busy=false;draw()}
 }
 function cancel(){stopped=true;resolveGate?.(false)}
 async function execute(){
  let graph
  try{graph=validatedFlow(flow)}catch(e){msg(e.message,true);return}
  running=busy=true;stopped=false;states.clear();metrics.clear();draw()
  const started=performance.now(),outputs=new Map()
  trace.replaceChildren(el('h3','','Run timeline'))
  msg('Running local tools · No model calls or external writes.')
  const wait=()=>new Promise(r=>setTimeout(r,0))
  try{
   while(outputs.size<graph.nodes.length&&!stopped){
    const batch=graph.nodes.filter(n=>!outputs.has(n.id)&&n.inputs.every(i=>outputs.has(i)))
    await Promise.all(batch.map(async n=>{
     const line=el('div','wf-step'),badge=el('span','','Running')
     line.append(el('strong','',n.name),badge);trace.append(line)
     states.set(n.id,'Running');announce(kinds[n.type][0],'running')
     const start=performance.now()
     const rows=[...new Map(n.inputs.flatMap(i=>outputs.get(i)).map(row=>[row.id,row])).values()]
     let data=rows,state='Done'
     if(!source(n.type)&&!rows.length)state='Skipped'
     else if(n.type==='knowledge'){
      const excerpts=await context.knowledge(n.query)
      data=excerpts.map((title,i)=>({id:'knowledge-'+i,title,tags:'Document excerpt'}))
     }else if(n.type==='assistant'){
      const prompt=n.query+'\n\n'+rows.slice(0,3).map(row=>[row.title,row.tags].join(' · ')).join('\n').slice(0,1200)
      const preview=el('div','wf-results')
      preview.append(el('p','',prompt),btn('Review draft in Ask AI',()=>context.ask(prompt)))
      line.append(preview)
      data=rows.slice(0,3)
     }
     else if(source(n.type))data=(context[n.type]||[]).map((r,i)=>listing(n.type,r,i))
     else if(n.type==='filter'){
      data=filterWithEvidence(rows,n.query)
     }else if(n.type==='branch'&&rows.length<Number(n.query)){state='Blocked';data=[]}
     else if(n.type==='approval'){
      states.set(n.id,'Review');paint()
      badge.textContent=rows.length+' to review'
      const controls=el('div','wf-decision')
      const approved=await new Promise(resolve=>{
       const finish=ok=>{pending.delete(finish);resolve(ok)}
       pending.add(finish)
       controls.append(btn('Approve '+rows.length,()=>finish(true),'wf-run'),btn('Decline',()=>finish(false)))
       line.append(controls,results(rows))
       msg('Waiting for human approval in the run timeline.')
       controls.scrollIntoView({block:'nearest'})
      })
      controls.remove()
      if(!approved){state='Declined';data=[]}
     }else if(n.type==='result')line.append(results(rows))
     if(stopped){state='Cancelled';data=[]}
     const duration=Math.round((performance.now()-start)*100)/100
     states.set(n.id,state);metrics.set(n.id,{duration,count:data.length});outputs.set(n.id,data)
     badge.textContent=state+' · '+data.length+' · '+duration+' ms'
     announce(kinds[n.type][0],state.toLowerCase(),duration,data.length)
    }))
    paint();await wait()
   }
   const count=graph.nodes.filter(n=>n.type==='result').reduce((sum,n)=>sum+(outputs.get(n.id)?.length||0),0)
   msg((stopped?'Cancelled':'Finished')+' · '+count+' shortlist entries · '+Math.round(performance.now()-started)+' ms including review · 0 model calls')
  }catch(e){cancel();announce('Workflow','error');msg('Run failed. '+e.message,true)}
  finally{running=busy=false;draw()}
 }
 function results(rows){
  const list=el('div','wf-results')
  for(const row of rows){
   const item=el('div'),title=el('strong','',row.title)
   if(/^https:\/\//i.test(row.url||'')){
    const link=el('a','',' ↗');link.href=row.url;link.rel='noopener noreferrer';link.target='_blank';link.setAttribute('aria-label','Open '+row.title);title.append(link)
   }
   item.append(title,el('small','',row.tags))
   if(row.evidence?.length)item.append(el('small','wf-evidence','Matched '+row.evidence.join('  /  ')))
   list.append(item)
  }
  return list
 }
 const pending=new Set()
 resolveGate=()=>{for(const finish of pending)finish(false)}
 draw();msg('Loading workflow…')
 ;(async()=>{
  try{
   const saved=await context.load()
   if(saved){
    check(saved.version===1&&Array.isArray(saved.history),'Unsupported workflow version.')
    history=saved.history.slice(0,5).map(validatedFlow)
    if(history.length)flow=copy(history[0])
   }
   msg('Local tools · Drag nodes or use arrow keys. Select a node to change its inputs.')
  }catch{msg('Unable to load saved workflows. Showing the starter flow.',true)}
  finally{
   busy=false
   if(alive){draw();requestAnimationFrame(fit)}
  }
 })()
 const resize=new ResizeObserver(()=>{if(alive&&!drag)fit()})
 resize.observe(wrap)
 const observer=new MutationObserver(()=>{if(!host.isConnected)dispose()})
 observer.observe(document.body,{childList:true,subtree:true})
 function dispose(){alive=false;cancel();resize.disconnect();observer.disconnect()}
 return dispose
}
