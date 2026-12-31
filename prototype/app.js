import {tasks,match,review,update,enableBatch} from './board.js'
import {watchChatUsage} from './assets/agent-view.js'
import {readStation,peer} from './station.js'
import {syncMap} from './atlas.js'
import {openPlan,updatePlanCount,clearBookmarks} from './assets/plan.js'
function element(tag,text,cls='',id=''){
 const node=document.createElement(tag)
 node.textContent=text
 if(cls)node.className=cls
 if(id)node.id=id
 return node
}
const el=id=>document.getElementById(id)
const saved=new Set()
window.addEventListener('b4r:clear-drafts',()=>{
 saved.clear()
 el('plan').close()
 render()
})
let selected
let connected=false,busy=false,engine
const localCount=tasks.length
const summarize=element('button','Ask station agent','','summarize')
summarize.hidden=true
el('refresh').before(summarize)
function forgetPeer(){
 if(engine)engine.registry.cache.delete(engine.registry.cacheKey(new URL(peer).origin,'field_station'))
}
async function loadPeer(){
 forgetPeer()
 const session=await Promise.race([engine.resolveRemote(peer,[]),new Promise((_,reject)=>setTimeout(()=>reject(Error('Timed out')),6000))])
 if(session.network.name!=='field_station')throw Error('Unexpected peer')
 return session
}
summarize.onclick=async()=>{
 if(!connected||busy||!engine)return
 if(!engine.byokKey&&!engine.publisherFundedLLM){
  el('ready').textContent='Connect your model provider first. The manual finder works without a key.'
  el('bot').showModal()
  return
 }
 if(!confirm('Send a fixed request and the public Field Station snapshot to your configured AI provider? No personal filters or chat history will be included.'))return
 busy=true
 connectionUI()
 el('status').textContent='Reading the station agent’s latest snapshot…'
 try{
  const session=await loadPeer()
  const {result}=await session.invoke({user_message:{text:'Summarize available tasks with IDs and durations. Preserve the exact title of every task verbatim. Do not claim any task.'}})
  el('status').textContent='Agent summary · Verify before saving. '+result.text.slice(0,700)
 }catch{el('status').textContent='Agent unavailable. You can still refresh the task list.'}
 finally{busy=false;connectionUI()}
}
function connectionUI(){
 el('connect').textContent=busy?'Checking…':connected?'Disconnect':'Connect project'
 el('refresh').hidden=el('visit').hidden=!connected
 summarize.hidden=!connected||!engine
 for(const id of ['refresh','connect','reset','save','claim','skill','time','show','summarize','ask'])if(el(id))el(id).disabled=busy
 for(const b of el('list').children)b.disabled=busy
}
function clearStation(){
 for(const t of tasks)if(t.partner)saved.delete(t.id)
 tasks.splice(localCount)
 forgetPeer()
 el('saved').replaceChildren()
 connected=false
 el('source').textContent='Add tasks from a separate weather project.'
}
async function syncStation(check){
 if(busy)return
 busy=true
 connectionUI()
 let message=''
 try{
  if(!connected&&engine)await loadPeer()
  const rows=await readStation()
  let stale=false
  for(const old of tasks.filter(x=>x.partner&&saved.has(x.id))){
   if(!rows.some(x=>x.id===old.id&&x.open&&x.revision===old.revision)){saved.delete(old.id);stale=true}
  }
  tasks.splice(localCount,Infinity,...rows)
  if(!connected)selected=null
  connected=true
  el('source').textContent='Checked at '+new Date().toLocaleTimeString()+' · '+rows.filter(x=>x.open).length+' open'
  if(stale)message='A changed task was removed from your plan.'
  if(check){
   if(review(check.id,check.revision)){saved.add(check.id);message='Availability checked. Saved locally, without reserving the task.'}
   else message='This task changed or was claimed. Review the remaining options.'
  }
 }catch(error){
  clearStation()
  message='Field Station unavailable. Partner tasks removed. Local tasks still work.'
  console.warn(error.message)
 }finally{busy=false;render(message);connectionUI()}
}
el('connect').onclick=()=>{
 if(connected){clearStation();render('Disconnected. Partner tasks removed from this tab.');connectionUI()}
 else el('permission').showModal()
}
el('allow').onclick=()=>{el('permission').close();syncStation()}
el('deny').onclick=()=>el('permission').close()
el('refresh').onclick=()=>syncStation()
function render(message=''){
 const rows=match(el('skill').selectedIndex?[el('skill').value]:[],Number(el('time').value))
 const t=rows.find(x=>x.id===selected)||rows[0]
 selected=t?.id
 syncMap(rows,t,id=>{if(!busy){selected=id;render();el('panel').focus()}})
 el('status').textContent=message
 el('count').textContent=rows.length+' open task'+(rows.length===1?'':'s')
 updatePlanCount(saved.size)
 el('list').replaceChildren(...rows.map(x=>{
  const b=document.createElement('button')
  b.setAttribute('aria-pressed',x===t)
  b.append(element('small',x.project+' · '+x.skill),element('b',x.title),x.minutes+' min · Review by '+x.reviewer)
  b.onclick=()=>{selected=x.id;render();el('panel').focus({preventScroll:true});if(innerWidth<=780)el('panel').scrollIntoView({block:'nearest'})}
  return b
 }))
 const p=el('panel');p.tabIndex=-1
 if(!t){p.textContent='No open task fits. Try more time or a different skill.';return}
 const {id,revision}=t
 p.replaceChildren(element('small',t.project+' / '+t.skill+' / '+t.minutes+' min'),element('h2',t.title),element('p',t.brief),element('h3','What '+t.reviewer+' will review'),element('p',t.done),element('button',saved.has(id)?'Remove from plan':'Save to my plan','primary','save'),element('button','Simulate another claim','quiet','claim'))
 if(t.partner)el('claim').remove()
 el('save').onclick=()=>{
 if(t.partner&&!saved.has(id))return syncStation({id,revision})
 if(!review(id,revision))return render('This task changed. Check the next available option.')
 if(saved.has(id))saved.delete(id);else saved.add(id)
 render(saved.has(id)?'Saved locally. No application sent.':'Removed from your plan.')
 }
 if(!t.partner)el('claim').onclick=()=>{update(id,false);saved.delete(id);render('Someone claimed “'+t.title+'”. '+(rows.length>1?'The next available task is selected.':'No other matching task is open.'))}
}
for(const k of ['skill','time'])el(k).onchange=()=>{selected=null;render()}
el('reset').onclick=()=>{clearStation();tasks.forEach(x=>update(x.id,true));saved.clear();clearBookmarks();el('skill').selectedIndex=0;el('time').value=120;selected=null;render('Local demo reset.');connectionUI()}
el('show').onclick=()=>openPlan(tasks.filter(t=>saved.has(t.id)),id=>{saved.delete(id);render('Removed from your plan.')})
// Local routes intercept at the parent. Guard the remaining runtime inputs
// before their target listeners run, including steering while a turn is active.
function reviewChat(publisher){
 const input=el('ns-input'),send=el('ns-send'),review=el('chat-review')
 const busy=()=>input.closest('.ns-inputbar').dataset.turnActive==='true'
 input.dataset.agentCheck='input'
 send.dataset.agentCheck='send'
 let pending=null,once=false
 function clear(){
  pending=null
  el('review-text').textContent=''
  if(review.open)review.close()
 }
 function intercept(e){
  if(e.type==='keydown'&&(e.key!=='Enter'||e.isComposing||e.keyCode===229))return
  if(once){once=false;return}
  e.preventDefault()
  e.stopImmediatePropagation()
  if(!input.value.trim()||review.open||!el('bot').open||e.repeat)return
  pending={text:input.value,active:busy()}
  el('review-text').textContent=pending.text
  const destination=publisher?'OpenAI through the local gateway':'your selected model provider'
  el('review-title').textContent=pending.active?'Allow an update to this conversation?':'Allow AI to process this message?'
  el('review-scope').textContent='Allow once sends the message below to '+destination+'. Chat history and public tool results may be included.'
  review.showModal()
 }
 el('review-edit').onclick=()=>{clear();input.focus()}
 el('review-send').onclick=()=>{
  const valid=pending&&review.open&&el('bot').open&&pending.text===input.value&&pending.active===busy()&&!send.disabled
  clear()
  if(!valid){input.focus();return}
  once=true
  try{send.click()}finally{once=false}
 }
 review.oncancel=()=>{clear();input.focus()}
 el('bot').addEventListener('close',clear)
 window.addEventListener('pagehide',clear)
 input.autocomplete='off'
 const reset=el('ns-newchat')
 const resetUsage=watchChatUsage(engine.trace)
 reset.addEventListener('click',()=>{
  resetUsage()
  clear()
  el('ns-rows')?.replaceChildren()
  input.value=''
  input.dispatchEvent(new Event('input',{bubbles:true}))
 })
 window.addEventListener('b4r:clear-drafts',()=>{
  clear()
  input.value=''
  if(busy()||reset.disabled){
   // A previous stream can still append tool output. Discard that document.
   document.body.hidden=true
   location.reload()
   return
  }
  reset.click()
 })
 input.addEventListener('keydown',intercept,true)
 send.addEventListener('click',intercept,true)
}
function focusChat(){
 const input=el('ns-input')
 if(!input)return
 input.setAttribute('aria-label','Ask about companies or sample tasks')
 input.placeholder='Ask about roles, cities or projects'
 if(el('bot').open)input.focus({preventScroll:true})
}
el('ask').onclick=()=>{
 el('bot').showModal()
 el('bot').scrollTop=0
 focusChat()
}
// Keep the same keyboard-accessible launcher above the fullscreen map.
const askLauncher=el('ask')
const askHome=document.createComment('Ask AI header slot')
askLauncher.before(askHome)
const tourTitle=document.querySelector('#city-tour .world-title')
function positionAsk(){
 const touring=document.body.hasAttribute('data-world')&&el('atlas').hasAttribute('data-touring')&&!el('city-tour').hidden
 if(touring&&tourTitle)tourTitle.append(askLauncher)
 else if(askLauncher.previousSibling!==askHome)askHome.after(askLauncher)
}
const askLayout=new MutationObserver(positionAsk)
for(const target of [document.body,el('atlas'),el('city-tour')]){
 askLayout.observe(target,{attributeFilter:['data-world','data-touring','hidden']})
}
positionAsk()
render()
if(tasks.length>=4096)void enableBatch()
try{
 const {boot}=await import('./runtime/index.js')
 const base=new URL('./',location.href).href
 engine=(await boot('#agent-app',{originUrl:base,sandboxWorkerUrl:new URL('runtime/sandbox-worker.js',base).href})).engine
 const agentLink = document.getElementById('my-agent')
 const remoteCalls = new Set()
 engine.trace.addEventListener('event', ({detail}) => {
  if (detail.kind !== 'remote_call' || detail.phase === 'update') return
  if (detail.phase === 'start') remoteCalls.add(detail.id)
  else remoteCalls.delete(detail.id)
  agentLink.toggleAttribute('data-communicating', remoteCalls.size > 0)
  const label = remoteCalls.size ? 'My agent · contacting a connected agent' : 'My agent'
  agentLink.title = label
  agentLink.setAttribute('aria-label', label)
 })
 reviewChat(engine.publisherFundedLLM)
 el('agent-app').inert=false
 summarize.hidden=!connected
 if(engine.publisherFundedLLM){
  el('bot').querySelector('p').textContent='Chat messages and public results go to OpenAI. Local searches stay here. Leave out personal details.'
  el('ready').textContent='OpenAI · local gateway'
 }else el('ready').textContent='Browser runtime loaded.'
 const welcome=el('agent-app').querySelector('.ns-msg.bot')
 if(welcome){
  const ui=el('ask-start').content.cloneNode(true)
  if(engine.publisherFundedLLM)welcome.replaceChildren()
  welcome.classList.add('ask-welcome')
  welcome.append(ui.querySelector('.ask-intro'))
  el('agent-app').querySelector('.ns-agents').append(ui.querySelector('.ask-route'))
  el('agent-app').querySelector('.ns-inputbar').before(ui.querySelector('.guide-return'))
  el('ns-input').setAttribute('aria-describedby','ask-delivery')
  el('agent-app').dispatchEvent(new Event('assistant-ready'))
 }
 focusChat()
 if(location.protocol==='https:'||document.documentElement.hasAttribute('data-public-demo')){
  import('./assets/provider-picker.js').then(({setupProviderPicker})=>{
   setupProviderPicker(el('agent-app'))
  }).catch(()=>console.error('Optional provider picker failed to load.'))
 }
}catch(e){el('ready').textContent='Assistant unavailable. The local finder still works.';console.error(e)}
try{
 const {mountWebMCP}=await import('./assets/webmcp-adapter.js')
 mountWebMCP()
}catch{}
