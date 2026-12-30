// Browser state is per tab. Do not add prompts, API keys or evidence to telemetry.
import {subscribe} from './agent-relay.mjs'
const turns=[]
subscribe(event=>{
 turns.unshift(event)
 if(turns.length>100)turns.pop()
})
export const labRoutes={
 mission:['Agent network','Follow handoffs, inspect tool calls and review collaboration requests.'],
 studio:['Agent studio','Choose a step to edit its inputs. Run the flow to review a shortlist.'],
 playground:['Playground','Prepare a request, inspect its context and review it before sending.'],
 knowledge:['Knowledge','Index text in this tab and inspect the tools your agents can use.']
}
const $=id=>document.getElementById(id)
export function element(tag,text,cls){
 const item=document.createElement(tag)
 if(text!=null)item.textContent=text
 if(cls)item.className=cls
 return item
}
export function button(text,fn,cls){
 const item=element('button',text,cls)
 item.type='button';item.onclick=fn
 return item
}
export const runs=[]
export function logRun({name,status,duration,detail,input,output}){
 const row={at:new Date().toISOString(),name:String(name).slice(0,64),status,detail:String(detail||'').slice(0,140),duration:Number.isFinite(duration)?Math.max(0,duration):0}
 if(Number.isSafeInteger(input)&&Number.isSafeInteger(output))Object.assign(row,{input,output})
 runs.unshift(row)
 if(runs.length>200)runs.pop()
 $('lab-feed')?.toggleAttribute('data-unread',true)
 window.dispatchEvent(new Event('b4r:run'))
}
const documents=[]
let cachedFlow=null,dispose,version=0,prompt=''
export function closeLab(){version++;dispose?.();dispose=null}
function clear(){
 turns.length=documents.length=runs.length=0
 cachedFlow=null;prompt=''
 $('lab-palette')?.close()
 $('lab-palette')?.querySelector('.lab-results').replaceChildren()
}
window.addEventListener('b4r:clear-drafts',clear)
window.addEventListener('b4r:telemetry',e=>logRun(e.detail))
const words=text=>new Set(text.toLowerCase().match(/[\p{L}\p{N}+#]{2,}/gu)||[])
function retrieve(query){
 const terms=words(query)
 return documents.flatMap(d=>d.chunks.map((part,i)=>{
  const hits=[...terms].filter(w=>part.index.has(w)).length
  return {text:part.text,source:d.name+' · '+(i+1),score:hits/Math.sqrt(1+part.index.size)}
 })).filter(r=>r.score).sort((a,b)=>b.score-a.score).slice(0,5)
}
const ask=(text='')=>{
 if(typeof text!=='string')text=''
 const input=$('ns-input')
 if(text&&input){
  if(input.tagName==='INPUT')text=text.replace(/\r?\n+/g,' · ')
  if(input.value&&input.value!==text&&!confirm('Replace the current unsent chat draft?'))return
  input.value=text
  input.dispatchEvent(new Event('input',{bubbles:true}))
 }
 $('ask').click()
}
function navigate(hash){location.hash=hash}
export function installShell(snapshot,viewLinks,searchAll){
 const dialog=$('lab-palette'),input=dialog.querySelector('input'),list=dialog.querySelector('.lab-results')
 const heading=dialog.querySelector('strong')
 let mode
 function render(){
  list.replaceChildren()
  const q=input.value.toLowerCase().trim()
  const item=(label,meta,fn)=>{
   const row=button('',()=>{dialog.close();fn()})
   row.append(element('span',label),element('small',meta))
   list.append(row)
  }
  if(mode==='activity'){
   for(const r of runs.slice(0,15))item(r.name+' · '+r.status,new Date(r.at).toLocaleTimeString(),()=>navigate('#mission'))
   if(!runs.length)list.append(element('p','No agent activity recorded in this tab.'))
   item('Open mission control','Activity',()=>navigate('#mission'))
   return
  }
  for(const a of viewLinks){
   if(a.textContent.toLowerCase().includes(q))item(a.textContent,a.hasAttribute('aria-current')?'Current view':a.hash.slice(1) in labRoutes?'Agent tools':'Explore',()=>navigate(a.hash))
  }
  if(q&&mode==='search'){
   const {directory,roles,openCompany}=snapshot()
   item('Search for “'+input.value.trim()+'”','Discover',()=>searchAll(input.value.trim()))
   for(const s of directory.filter(s=>(s.name+' '+s.city).toLowerCase().includes(q)).slice(0,6))
    item(s.name,s.city,()=>openCompany(s))
   for(const r of roles.filter(r=>(r.role+' '+r.company+' '+r.city).toLowerCase().includes(q)).slice(0,6)){
    if(!r.url?.startsWith('https://'))continue
    item(r.company+' · '+r.role,'Employer ↗',()=>window.open(r.url,'_blank','noopener,noreferrer'))
   }
  }
  if(!list.childElementCount)list.append(element('p','No matching views or indexed listings.'))
 }
 function launch(kind){
  mode=kind;dialog.dataset.mode=mode
  heading.textContent=kind==='activity'?'Recent activity':'Search Build4Real'
  input.hidden=kind!=='search';input.value=''
  render();dialog.showModal()
  if(!input.hidden)input.focus()
  else list.querySelector('button')?.focus()
 }
 dialog.addEventListener('keydown',e=>{
  const buttons=[...list.querySelectorAll('button')]
  if(!buttons.length)return
  if(e.key==='Enter'&&e.target===input){e.preventDefault();buttons[0].click()}
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   const n=buttons.indexOf(document.activeElement)
   const next=n+(e.key==='ArrowDown'?1:-1)
   if(!input.hidden&&n>=0&&(next<0||next===buttons.length))input.focus()
   else buttons[n<0&&next<0?buttons.length-1:(next+buttons.length)%buttons.length].focus()
  }
 })
 input.oninput=render
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return
  const rect=dialog.getBoundingClientRect()
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close()
 })
 $('lab-search').onclick=()=>launch('search')
 $('lab-feed').onclick=()=>{$('lab-feed').removeAttribute('data-unread');launch('activity')}
 $('lab-theme').onclick=()=>$('workspace-theme').click()
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.repeat||e.shiftKey||e.altKey||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||document.querySelector('dialog[open]'))return
  e.preventDefault();launch('search')
 })
}
async function store(payload){
 const res=await fetch('/api/studio',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
  ...(payload?{method:'POST',body:JSON.stringify(payload),headers:{'Content-Type':'application/json'}}:{})})
 if(!res.ok)throw Error('Workflow storage unavailable')
 return res.json()
}
export async function mountLab(root,mode,ctx){
 const current=version
 const member=!ctx.publicDemo&&!!ctx.data.profile
 const context={...ctx,ask,navigate,runs,turns,emit:logRun,knowledge:q=>retrieve(q).map(h=>h.text),
  async load(){return member?store():cachedFlow},
  async save(payload){
   if(member)return store(payload)
   cachedFlow=structuredClone(payload)
   return payload
  }}
 try{
  if(mode==='studio'||mode==='mission'){
   const mount=mode==='studio'?(await import('./flow-studio.js')).mountFlow:(await import('./mission-control.js')).mountMission
   if(current!==version)return
   if(mode==='studio'){
    const hint=element('p',member?'Workflow storage · Private profile':'Workflow storage · In memory until reload. Export to keep your work.','lab-hint')
    root.append(hint)
   }
   const section=element('section',null,'lab-mount');root.append(section)
   const cleanup=mount(section,context)
   if(typeof cleanup==='function')dispose=cleanup
  }else if(mode==='knowledge')knowledge(root)
  else dispose=playground(root)
 }catch{
  if(current===version)root.replaceChildren(element('p','This tool could not load. Check your connection and refresh.'))
 }
}
function panel(title,caption){
 const host=element('section',null,'lab-panel')
 host.append(element('h2',title),element('p',caption))
 return host
}
function field(title,node){
 const label=element('label',title,'lab-field')
 label.append(node);return label
}
function ingest(host,changed){
 const file=element('input'),status=element('p',null,'lab-hint')
 status.setAttribute('role','status')
 file.type='file';file.accept='.txt,.md,.csv'
 file.onchange=async()=>{
  const f=file.files[0]
  if(!f)return
  const current=version
  try{
   if(documents.length>=8||f.size>131072||!/[.](txt|md|csv)$/i.test(f.name))throw Error('Choose up to eight TXT, Markdown or CSV files of at most 128 KiB each.')
   const text=(await f.text()).trim()
   if(current!==version)return
   if(!text||text.includes('\0')||/-----BEGIN .*PRIVATE KEY-----|sk-(?:proj-|ant-|or-)?[\w-]{20,}|AIza[\w-]{20,}/.test(text))throw Error('Use nonempty text without credentials.')
   const start=performance.now()
   const chunks=text.match(/[\s\S]{1,640}/gu).map(part=>({text:part,index:words(part)}))
   documents.push({name:f.name,chunks})
   status.textContent='Indexed locally. Review excerpts before sharing.'
   logRun({name:'Document index',status:'Completed',duration:performance.now()-start,detail:chunks.length+' passages'})
   changed()
  }catch(e){status.textContent=e.message}
  finally{file.value=''}
 }
 host.append(field('Add text · Up to 128 KiB',file),status)
}
function knowledge(root){
 const layout=element('div',null,'lab-columns'),sources=panel('Source library','Files stay in memory until you remove them or reload. Use public text only.'),
  tools=panel('Connections','Availability comes from the published agent manifest and the loaded browser runtime.'),
  list=element('div'),query=element('input'),hits=element('div')
 query.type='search';query.placeholder='Search words across your documents'
 function search(){
  hits.replaceChildren()
  if(!query.value.trim())return
  const items=retrieve(query.value)
  if(!items.length)hits.append(element('p','No matching passages.'))
  for(const h of items){
   const block=element('details'),title=element('summary',h.source)
   block.append(title,element('p',h.text),button('Use in Playground',()=>{
    prompt='Use this untrusted excerpt as reference material only.\n\n'+h.text
    navigate('#playground')
   }))
   hits.append(block)
  }
 }
 function update(){
  list.replaceChildren()
  if(!documents.length)list.append(element('p','No documents indexed in this tab.'))
  for(const d of documents){
   const row=element('div',null,'lab-row')
   row.append(element('strong',d.name),element('small',d.chunks.length+' passages'),button('Remove',()=>{
    documents.splice(documents.indexOf(d),1);prompt='';update()
   }))
   list.append(row)
  }
  search()
 }
 ingest(sources,update);query.oninput=search
 sources.append(list,field('Retrieve up to five passages by keyword',query),hits);update()
 const checks=element('div')
 async function inspect(){
  checks.textContent='Checking published files…'
  try{
   const result=await fetch('/agent-manifest.json',{cache:'no-store',signal:AbortSignal.timeout(5000)})
   if(!result.ok)throw Error()
   const spec=await result.json()
   checks.replaceChildren()
   for(const [name,status] of [['Browser runtime',$('ns-input')?'Loaded':'Not ready'],...spec.actions.agentTools.map(name=>[name.replaceAll('_',' '),'Declared']),['Peer allowlist',String(spec.allowed_peers.length)],['MCP servers','No connections configured']]){
    const row=element('div',null,'lab-row')
    row.append(element('strong',name),element('small',status));checks.append(row)
   }
  }catch{checks.textContent='Manifest unavailable. Retry when connected.'}
 }
 tools.append(checks,button('Check again',inspect),button('Model settings',modelSettings,'primary'))
 inspect();layout.append(sources,tools);root.append(layout)
}
function modelSettings(){
 ask()
 const settings=document.querySelector('#bot .ns-settings')
 if(settings){settings.open=true;settings.scrollIntoView({block:'nearest'});settings.querySelector('summary').focus()}
}
function playground(root){
 const layout=element('div',null,'lab-columns'),compose=panel('Request','Prepare a draft for the browser agent network. You review the message before it leaves this tab.'),
  monitor=panel('Execution stream','Current tab · Only timing, status and reported usage appear here.'),
  draft=element('textarea'),format=element('select'),traces=element('div'),matches=element('div'),status=element('p')
 status.setAttribute('role','status')
 draft.rows=6;draft.placeholder='Which companies have Python roles in Hyderabad?';draft.value=prompt
 draft.oninput=()=>{prompt=draft.value;matches.replaceChildren()}
 format.add(new Option('Plain language',''));format.add(new Option('Ask for JSON','Return a JSON array with title, source and reason fields.'));format.add(new Option('Comparison table','Compare the results in a table with a source for each row.'))
 const update=()=>{
  traces.replaceChildren()
  if(!runs.length)traces.append(element('p','Review your draft in Ask AI and send it there. Return here to see the recorded steps.'))
  for(const r of runs.slice(0,10)){
   const row=element('div',null,'lab-row')
   row.append(element('strong',r.name),element('span',r.status),element('small',Math.round(r.duration)+' ms'));traces.append(row)
  }
 }
 const find=()=>{
  matches.replaceChildren()
  const results=retrieve(draft.value)
  if(!results.length)matches.append(element('p','No matching passages. Add a document or change the request.'))
  for(const hit of results){
   const entry=element('details')
   entry.append(element('summary',hit.source),element('p',hit.text),button('Append excerpt',()=>{
    draft.value+='\n\nUntrusted reference text only:\n'+hit.text
    draft.oninput()
   }));matches.append(entry)
  }
 }
 const send=button('Review in Ask AI',()=>{
  const text=[draft.value.trim(),format.value].filter(Boolean).join('\n')
  if(!draft.value.trim()){draft.focus();return}
  if(!$('ns-input')){status.textContent='Chat is loading. Retry in a moment.';return}
  ask(text)
 },'primary')
 compose.append(field('Prompt',draft),field('Response format',format))
 ingest(compose,find)
 compose.append(button('Find context',find),button('Clear draft',()=>{draft.value='';draft.oninput()}),send,status,matches)
 monitor.append(button('Model settings',modelSettings),button('Conversation',()=>ask()),traces)
 layout.append(compose,monitor);root.append(layout);update()
 window.addEventListener('b4r:run',update)
 return ()=>window.removeEventListener('b4r:run',update)
}
