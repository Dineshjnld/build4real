// The stream carries invalidations only. Resolve membership and sender on
// each read, never from a label, a project name, or text supplied by a peer.
export function teamLink(meet){
 const toggle=document.querySelector('#team-toggle'),panel=document.querySelector('#world-team')
 const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text})
 let stream,version=0,current,selected='',previous='',expiry,watchdog,sequence=0
 function close(){
  version++
  stream?.close()
  stream=null
  clearTimeout(expiry)
  clearInterval(watchdog)
  panel.replaceChildren()
  panel.hidden=true
  toggle.setAttribute('aria-expanded','false')
  current=null;previous='';selected=''
 }
 function display(data){
  const rooms=data.projects.filter(p=>['active','review'].includes(p.stage)&&p.requests.some(r=>r.state==='accepted'))
  if(!rooms.length){
   panel.textContent='Join an active project to meet a teammate’s agent.'
   panel.append(Object.assign(node('a','Browse projects'),{href:'#projects'}))
   return
  }
  const p=rooms.find(p=>p.id===selected)||rooms[0]
  selected=p.id
  const peer=p.mine?p.requests.find(r=>r.state==='accepted').alias:p.owner
  const picker=node('select')
  picker.ariaLabel='Agent project'
  for(const room of rooms)picker.add(new Option(room.name,room.id,false,room===p))
  picker.onchange=()=>{selected=picker.value;previous='';display(data)}
  const last=p.updates.at(-1)
  const rules=[
   ['What is our first task?',p.task],
   ['How will we review the work?',p.done],
   ['Who acts next?',p.stage==='review'?'The reviewer checks the evidence.':'The contributor submits work.']
  ]
  const question=q=>'[City agent asks] '+q
  const incoming=last?.mine===false&&rules.find(([q])=>last.note===question(q))
  const topic=node('select')
  topic.ariaLabel='Agent question'
  rules.forEach(([q],i)=>topic.add(new Option(q,i)))
  const status=node('small')
  status.textContent=stream?.readyState===1?'Connected · Private project thread':'Connecting to team…'
  const draft=node('p'),approve=node('button',incoming?'Approve reply':'Approve question')
  const build=()=>incoming?'[City agent replies] '+incoming[1]:question(rules[topic.selectedIndex][0])
  topic.onchange=()=>draft.textContent=build()
  topic.onchange()
  panel.replaceChildren(picker,status,node('strong',data.profile.alias+' ↔ '+peer))
  if(last)panel.append(node('p',last.alias+' · '+last.note))
  panel.append(node('small',incoming?'Your agent drafted this from the shared brief':'Your teammate reviews the reply before sending.'))
  if(!incoming)panel.append(topic)
  panel.append(draft,approve)
  const token=version
  approve.onclick=async()=>{
   if(token!==version||!approve.isConnected||approve.disabled||draft.textContent!==build())return
   approve.disabled=topic.disabled=picker.disabled=true
   try{
    const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({op:'update',id:p.id,revision:p.revision,note:build()}),signal:AbortSignal.timeout(10000)})
    if(!r.ok)throw Error()
    if(token===version)await sync()
   }catch{if(token===version&&approve.isConnected)panel.textContent='Delivery unconfirmed. Reopen Team agents to refresh.'}
  }
  const key=p.id+'-'+p.updates.length
  if(previous&&previous!==key&&last?.note.startsWith('[City agent ')){
   meet([data.profile.alias,peer],last.mine)
  }
  previous=key
 }
 async function sync(){
  const token=version,id=++sequence
  try{
   const r=await fetch('/api/workspace?community_only=true',{cache:'no-store',signal:AbortSignal.timeout(10000)})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(token!==version||id!==sequence)return
   if(!data.profile||Date.parse(data.profile.expires)<=Date.now()){
    close()
    panel.hidden=false;toggle.setAttribute('aria-expanded','true')
    panel.textContent='Create a profile and join a project to connect.'
    panel.append(Object.assign(node('a','Open workspace'),{href:'#workspace'}))
    return
   }
   if(current&&current.profile.expires!==data.profile.expires)return close()
   if(!stream){
    expiry=setTimeout(close,Date.parse(data.profile.expires)-Date.now())
    stream=new EventSource('/api/referrals/stream')
    stream.onmessage=sync
    stream.onopen=stream.onerror=()=>{
     const status=panel.querySelector('small')
     if(status)status.textContent=stream?.readyState===1?'Connected · Private project thread':'Reconnecting…'
    }
    watchdog=setInterval(()=>{if(stream?.readyState!==1)sync()},8000)
   }
   if(JSON.stringify(current?.projects)!==JSON.stringify(data.projects))display(data)
   current=data
  }catch{
   if(token===version&&id===sequence){close();toggle.textContent='Retry team link'}
  }
 }
 toggle.onclick=()=>{
  if(!panel.hidden)return close()
  toggle.textContent='Team agents'
  panel.hidden=false;toggle.setAttribute('aria-expanded','true')
  if(document.documentElement.hasAttribute('data-public-demo')){
   panel.textContent='Team messaging requires the workspace server.'
   return
  }
  panel.textContent='Checking project membership…'
  sync()
 }
 window.addEventListener('b4r:clear-drafts',close)
 return close
}
