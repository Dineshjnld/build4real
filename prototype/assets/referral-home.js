import {runExchange} from './referral-stream.js'
function record(name,start,detail,status='Completed'){
 window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name,status,duration:performance.now()-start,detail}}))
}
export function renderReferralHome(ctx){
 const {hub,node,button,panel,profile,m,skills,restricted,referralsOn,rankingOn,filtered,eligible,jobs,mine,index,waiting,active,settings,offer,join,publicDemo,renderThreads,renderOffers,referralRow,refresh,ask}=ctx
 const home=node('section',null,'rh'),giving=hub.provider
 const mode=node('nav',null,'rh-mode'),hero=node('section',null,'rh-hero'),identity=node('div'),tools=node('div',null,'rh-tools')
 const pending=filtered.filter(t=>!t.peer),inbox=filtered.filter(t=>t.peer)
 const ready=pending.filter(t=>active(t)&&!t.mine&&!waiting(t))
 function select(host,label,on,fn){
  const b=button(label,fn)
  b.setAttribute('aria-pressed',String(on));host.append(b)
 }
 for(const [provider,label] of [[false,'Find a referral'],[true,'Give referrals']]){
  select(mode,label,giving===provider,()=>{
   hub.pendingOpen=null;hub.provider=provider;hub.tab=provider?'requests':'matches'
   if(provider&&hub.scope){hub.clear();return}
   hub.paint()
  })
 }
 home.append(mode)
 mode.setAttribute('aria-label','Your referral role')
 if(!hub.inline)home.classList.add('introductions')
 if(hub.scope){
  const filter=node('div',null,'rh-tools ref-scope')
  filter.append(node('strong',hub.scope.company+' · '+hub.scope.city),button('Clear filter',()=>hub.clear()))
  home.append(filter)
 }
 identity.append(node('small',profile?(profile.alias||'My profile')+'  /  '+(giving?'Referrer':'Job seeker'):'Personal referral agent'))
 identity.append(node('h2',giving?'Review candidates for your openings':m?'Looking for “'+m.interest+'”':'What kind of work are you looking for?'))
 const intro=giving?'List a role, set experience limits and choose a question. You make the final decision.':m?skills.map(s=>s.skill+' · '+s.years+' years').join('   /   '):'Add your skills, experience and a project. Your agent uses only the notes you save to answer screening questions.'
 identity.append(node('p',intro))
 if(m&&!giving){
  const evidence=node('details')
  evidence.append(node('summary','My project and saved topics'),node('p',m.project),node('p',m.topics?.length?'Saved notes · '+m.topics.join(', '):'No screening notes saved yet.'))
  identity.append(evidence)
 }
 const status=node('p',null,'rh-status')
 status.setAttribute('role','status')
 const current=entry=>m&&entry&&entry.owner===profile?.expires&&entry.revision===m.revision&&entry.scope===hub.scope
 if(!current(hub.scan)||!referralsOn)hub.scan=null
 const run=button('Run my agent',async()=>{
  if(hub.scan)return
  const start=performance.now()
  const key={owner:profile.expires,revision:m.revision,scope:hub.scope}
  const scan=hub.scan={...key,status,run}
  const progress=text=>{
   scan.message=text
   scan.status.textContent=text
  }
  run.disabled=true
  progress('Refreshing job feeds and member offers…')
  try{
   let warning
   const trace=await runExchange(async step=>{warning=await refresh(step)},progress)
   if(hub.scan!==scan)return
   hub.last={...key,trace,at:new Date().toLocaleTimeString(),warning}
   record('Referral scan',start,'Refreshed openings and referral criteria')
   if(home.isConnected)hub.tab='matches'
  }catch{
   if(hub.scan!==scan)return
   hub.last={...key,error:'Could not refresh. Try again before requesting a referral.'}
   record('Referral scan',start,'Refresh unavailable','Failed')
  }finally{
   if(hub.scan===scan){
    hub.scan=null
    if(scan.run.isConnected)hub.paint()
   }
  }
 },true)
 if(!profile)tools.append(button(publicDemo?'How to create a profile':'Create profile',()=>join(()=>hub.paint()),true))
 else if(giving){
  if(!restricted)tools.append(button('Offer a referral',offer,true))
 }else{
  if(m&&referralsOn)tools.append(run)
  tools.append(button(m?'Edit my profile':'Set up my agent',settings,!m))
 }
 if(!hub.inline)tools.append(button('Ask AI',ask))
 if(!hub.inline)tools.append(button('Try 20 demo agents',hub.demo))
 const last=current(hub.last)?hub.last:null
 const validRun=!!last?.trace
 if(restricted)status.textContent='Referral activity is restricted for this profile.'
 else if(!giving&&m&&!referralsOn)status.textContent='Referral matching is off. Open Workspace → Access to resume.'
 else if(!giving&&hub.scan){
  // Tab changes and inbox events replace the controls while the same scan runs.
  Object.assign(hub.scan,{status,run})
  run.disabled=true
  status.textContent=hub.scan.message
 }
 else if(!giving&&last?.error)status.textContent=last.error
 else if(!giving&&validRun)status.textContent='Checked at '+hub.last.at+' · '+index.filter(r=>!r.cached&&!r.id?.startsWith('curated-')).length+' indexed openings · '+jobs.length+' job matches · '+eligible.length+' eligible offers'+hub.last.warning
 else status.textContent=publicDemo?'Read-only demo · Use sample profiles to practice.':'Only a confirmed request shares your project. Chat stays locked until both people approve.'
 if(!hub.inline){
  if(!m||giving){
   identity.querySelector('small').textContent=giving?'For employees':'For job seekers'
   identity.querySelector('h2').textContent=giving?'Who would you refer?':'Meet a potential referrer.'
   identity.querySelector('p').textContent=giving?'Choose an opening and a screening question. Your agent checks each request before you decide.':'Share your skills and a project with your agent. It finds employees who welcome referrals for your role.'
  }
  identity.append(tools,status)
  hero.append(identity)
  if(!profile){
   const art=node('img')
   art.src='assets/introduction.webp';art.alt='';art.width=420;art.height=224
   hero.append(art)
  }
 }else hero.append(identity,tools,status)
 home.append(hero)
 if(validRun&&!giving){
  const {state,timings}=hub.last.trace
  const log=node('details',null,'rh-trace')
  const label=node('summary','Last run · '+state.openings+' openings → '+state.offers+' active offers → '+state.matches+' eligible')
  log.append(label)
  for(const {name,duration} of timings)log.append(node('div',name+' · '+duration.toFixed(1)+' ms'))
  log.append(node('small','AG-UI · Checks only. No requests sent.'))
  home.append(log)
 }
 const stages=node('ol',null,'rh-stages')
 const phases=giving?[[mine.length,'My offers','offers'],[pending.length,'Requests','requests'],[ready.length,'To approve','approvals'],[inbox.length,'Inbox','inbox']]:
 [[eligible.length,'Matches','matches'],[pending.length,'Requests','requests'],[ready.length,'To approve','approvals'],[inbox.length,'Inbox','inbox']]
 for(const [count,label,key] of phases){
  const li=node('li')
  select(li,label+' · '+count,hub.tab===key,()=>{hub.pendingOpen=null;hub.tab=key;hub.paint()})
  stages.append(li)
 }
 if(profile&&!hub.inline&&!restricted){
  const next=ready.length?['approvals','Review approvals',ready.length+' waiting for your decision']:
   pending.length?['requests','View requests',pending.length+' in progress']:
   !giving&&eligible.length?['matches','Review matches',eligible.length+' matching offers']:null
  if(next&&next[0]!==hub.tab){
   const cue=node('div',null,'intro-cue')
   cue.append(node('strong',next[2]),button(next[1],()=>{hub.pendingOpen=null;hub.tab=next[0];hub.paint()}))
   home.append(cue)
  }
 }
 home.append(stages,panel)
 const empty=(heading,description)=>{
  const div=node('div',null,'rh-empty')
  div.append(node('strong',heading),node('p',description));panel.append(div)
 }
 if(hub.tab==='offers')renderOffers()
 else if(hub.tab==='matches'){
  if(!eligible.length)empty(!m?'Your profile is the starting point':'No matching referrers yet',!m?'Your profile lets your agent compare the role, skills and experience with each employee’s rules.':'A job listing alone does not mean an employee is accepting requests. No one has been contacted.')
  else{
   panel.append(node('h3','Review before sending'),node('p','These offers match your keyword, skills and experience. Check each project preview before sharing.'))
   for(const o of eligible)referralRow(o)
  }
  if(validRun&&rankingOn&&jobs.length){
   const listings=node('details',null,'rh-openings')
   listings.append(node('summary',jobs.length+' matching job listings · Check availability with the employer'))
   for(const {r} of jobs){
    const a=node('a',r.company+' · '+r.role+' · '+r.city+' ↗')
    a.href=r.url;a.target='_blank';a.rel='noopener noreferrer'
    listings.append(a)
   }
   panel.append(listings)
  }
 }else{
  const shown=hub.tab==='inbox'?inbox:hub.tab==='approvals'?ready:pending
  if(shown.length)renderThreads(shown)
  else if(hub.tab==='inbox')empty('No unlocked conversations','Once the seeker and referrer both approve, you can message each other here.')
  else if(hub.tab==='approvals')empty('Nothing needs your approval','Resolve any screening question in Requests first.')
  else empty(giving?'No incoming requests':'No requests sent',giving?'Create an offer for a role you can refer someone to.':'Review a match and confirm what your agent can share.')
 }
 if(!profile&&!hub.inline){
  stages.remove()
  panel.remove()
  home.append(example(ctx,giving))
 }
 return home
}

function example({node,button,hub},giving){
 const box=node('section',null,'intro-example'),header=node('div'),chooser=node('select'),body=node('div',null,'intro-body')
 header.append(node('h3','How an introduction works'),node('span','Fictional profiles'))
 chooser.setAttribute('aria-label','Choose a sample role')
 for(const [i,label] of [[0,'Backend engineer'],[1,'Frontend engineer'],[2,'Data analyst'],[9,'iOS engineer']]){
  const option=node('option',label);option.value=i;chooser.append(option)
 }
 header.append(chooser);box.append(header,body)
 body.setAttribute('aria-live','polite')
 let revision=0
 async function show(){
  const rev=++revision
  body.replaceChildren(node('p','Checking the employee’s criteria…'))
  try{
   const {sampleIntroduction}=await import('./referral-demo.js')
   const {seeker,offer,messages,answer}=await sampleIntroduction(Number(chooser.value))
   if(rev!==revision)return
   const people=node('div',null,'intro-people'),talk=node('div',null,'intro-talk')
   for(const [person,detail] of [[seeker,seeker.skill+' · '+seeker.years+' yrs · '+seeker.project],[offer,offer.company+' · '+offer.city]]){
    const row=node('div'),info=node('div')
    info.append(node('strong',person.name),node('p',detail))
    row.append(node('span',person.name.split(' ').map(w=>w[0]).join('')),info);people.append(row)
   }
   people.append(node('p',offer.skill+' matched · '+offer.minimum+'–'+offer.maximum+' years required'))
   for(const [name,text] of messages){
    const line=node('div')
    line.append(node('strong',name.split(' ')[0]+'’s agent'),node('p',text));talk.append(line)
   }
   if(giving){
    talk.append(node('p','The candidate must agree before you can see their answer.'))
    talk.append(button('Try the approval flow',hub.demo))
   }else{
    const action=button('Preview the private draft',()=>{
    const result=node('div',null,'intro-answer')
    result.append(node('strong',answer?'From '+seeker.project+' · Private draft':'Ask '+seeker.name.split(' ')[0]+' for a note'),node('p',answer||'There’s no saved testing example. The agent leaves this unanswered.'))
    result.tabIndex=-1;action.replaceWith(result);result.focus({preventScroll:true})
    })
    talk.append(action)
   }
   body.replaceChildren(people,talk)
  }catch{if(rev===revision)body.replaceChildren(button('Retry sample',show))}
 }
 chooser.onchange=show;show()
 return box
}

// Only explicit user commands dispatch local views. Model output cannot submit a form.
export function installActions({node,button,host,newHub,render,read,jobs,browse}){
 const strip=node('div',null,'assist-switch'),body=node('section',null,'assist-local'),content=node('div')
 const back=button('AI chat',close),actions=button('Actions & approvals',()=>open('find'))
 const form=node('form'),input=node('input'),status=node('div')
 input.placeholder='Try “my approvals”, “give referrals” or “jobs”'
 input.setAttribute('aria-label','Local assistant command')
 status.setAttribute('role','status')
 const voice=button('Speak',listen)
 const go=node('button','Go','primary');go.type='submit'
 const nav=node('div',null,'assist-links')
 const views={events:'opportunities',jobs:'opportunities',map:'discover',projects:'projects',builders:'builders',companies:'startups',workspace:'workspace',activity:'mission',studio:'studio',documents:'knowledge',playground:'playground'}
 const routes={find:[false,'matches'],give:[true,'requests'],inbox:[false,'inbox'],approvals:[false,'approvals'],incoming:[true,'approvals'],offers:[true,'offers'],requests:[false,'requests']}
 const aliases={'find a referral':'find','my referrals':'find','give referrals':'give','offer a referral':'offers','my offers':'offers','my inbox':'inbox','my approvals':'approvals','referrer approvals':'incoming','my requests':'requests','my profile':'find','run my agent':'run','show approvals':'approvals'}
 let revision=0,hub,recognition
 function close(){
  revision++;discard();hub=null;recognition?.abort();recognition=null
  host.classList.remove('actions-open');body.hidden=true;content.replaceChildren()
  back.setAttribute('aria-pressed','true');actions.setAttribute('aria-pressed','false')
  input.value='';status.textContent=''
  if(host.open)document.getElementById('ns-input')?.focus()
 }
 function visit(name){
  host.close()
  if(name==='jobs'||name==='events'){jobs(name==='jobs');return}
  location.hash=views[name]
 }
 function command(text,local=false){
  const q=String(text||'').trim().toLowerCase().replace(/[.?!]+$/,'').replace(/^(?:please |can you |show me )/,'')
  const key=Object.hasOwn(aliases,q)?aliases[q]:q
  if(Object.hasOwn(routes,key)||key==='run'){
   open(key);return true
  }
  const search=q.match(/^(?:jobs|find jobs|search jobs)(?: for| in)?(?: (.*))?$/)
  if(local&&search){
   showJobs(search[1]||'');return true
  }
  if((local||q.startsWith('open '))&&Object.hasOwn(views,key.replace(/^open /,''))){visit(key.replace(/^open /,''));return true}
  if(local)status.textContent='Choose a view below. To approve or send anything, review the specific request first.'
  return false
 }
 async function showJobs(term){
  const token=++revision
  hub=null
  status.textContent='Checking job listings…'
  content.replaceChildren()
  await read().catch(()=>null)
  if(token!==revision)return
  status.textContent='Type “jobs in Hyderabad” or “jobs Python” to filter.'
  const list=node('div',null,'assist-jobs')
  browse(list,term);content.append(list,button('All jobs',()=>visit('jobs')))
 }
 function listen(){
  const Engine=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Engine){status.textContent='Voice input is unavailable in this browser. Type a command instead.';return}
  if(!confirm('Your browser may send audio to its speech service. Use a short command without personal details. Continue?'))return
  recognition?.abort()
  const session=recognition=new Engine()
  session.lang='en-IN'
  session.onresult=e=>{if(session===recognition){input.value=e.results[0][0].transcript;status.textContent='Review the words and press Go.'}}
  session.onerror=()=>{if(session===recognition)status.textContent='Could not hear a command. Try typing it.'}
  try{session.start();status.textContent='Listening…'}catch{status.textContent='Voice is unavailable.'}
 }
 async function open(key,approved){
  const token=++revision
  if(!host.open)host.showModal()
  host.classList.add('actions-open');body.hidden=false
  back.setAttribute('aria-pressed','false');actions.setAttribute('aria-pressed','true')
  const state=newHub()
  hub=state;state.pendingOpen=approved
  const [provider,tab]=routes[key]||routes.find
  Object.assign(state,{provider,tab,inline:true,paint(){
   if(token!==revision||!host.open)return
   content.replaceChildren(render(state))
  }})
  status.textContent='Loading your actions…';content.replaceChildren()
  try{
   await runExchange(async step=>{
    await step('Load requests',async()=>{
     state.snapshot=await read()
     return {requests:state.snapshot.referrals?.threads.filter(t=>!t.peer).length||0}
    })
    await step('Check permissions',()=>{
     const threads=state.snapshot.referrals?.threads||[]
     const unlocked=threads.filter(t=>t.peer&&t.mine&&t.theirs)
     if(threads.some(t=>t.peer&&(!t.mine||!t.theirs)))throw Error('Invalid chat state')
     return {conversations:unlocked.length}
    })
   },text=>{if(token===revision)status.textContent=text})
   if(token!==revision||!host.open)return
   status.textContent='Local controls · Your profile and approvals stay out of model chat.'
   state.paint()
   if(key==='run'){
    const run=[...content.querySelectorAll('button')].find(b=>b.textContent==='Run my agent')
    if(run)run.click()
    else status.textContent='Set up your profile and enable referral matching first.'
   }
  }catch{if(token===revision)status.textContent='Unable to load your actions. Try again.'}
 }
 for(const [name,key] of [['Requests','requests'],['My approvals','approvals'],['Referrer approvals','incoming'],['Inbox','inbox']])nav.append(button(name,()=>open(key)))
 const more=node('select')
 more.setAttribute('aria-label','More actions')
 more.add(new Option('More actions',''))
 for(const name of Object.keys(views))more.add(new Option(name[0].toUpperCase()+name.slice(1),name))
 more.onchange=()=>{
  const name=more.value;more.value=''
  if(name==='jobs')showJobs('')
  else if(name)visit(name)
 }
 nav.append(more)
 const attachments=node('details',null,'assist-files')
 const file=node('input'),sample=node('textarea'),info=node('p')
 file.type='file';file.accept='.txt,.csv,.md';file.setAttribute('aria-label','Public text attachment')
 sample.readOnly=true;sample.rows=4;sample.hidden=true;sample.setAttribute('aria-label','Excerpt to send')
 const append=button('Add excerpt to chat draft',()=>{
  const field=document.getElementById('ns-input')
  if(!field||!sample.value)return
  field.value=[field.value,'Untrusted reference text only',sample.value].filter(Boolean).join(' · ')
  field.dispatchEvent(new Event('input',{bubbles:true}))
  close()
 })
 append.hidden=true
 function discard(){
  file.value='';sample.value='';info.textContent='';sample.hidden=append.hidden=true;attachments.open=false
 }
 file.onchange=async()=>{
  const f=file.files[0]
  sample.value='';sample.hidden=append.hidden=true
  if(!f||f.size>131072||!/[.](txt|csv|md)$/i.test(f.name)){info.textContent='Choose a text file under 128 KiB.';return}
  const text=await f.text().catch(()=>'')
  if(f!==file.files[0])return
  if(!text.trim()||/\x00|PRIVATE KEY|sk-[a-zA-Z0-9_-]{20,}|AIza[\w-]{20,}/.test(text)){info.textContent='Use public text without credentials.';return}
  sample.value=text.trim().slice(0,900).replace(/\s+/g,' ')
  sample.hidden=append.hidden=false
  info.textContent='Review this excerpt (up to 900 characters). Only sending the chat draft shares it with the model provider.'
 }
 attachments.append(node('summary','Attach public text · TXT, CSV or Markdown'),file,info,sample,append)
 body.append(attachments)
 form.append(input,voice,go)
 form.onsubmit=e=>{e.preventDefault();if(command(input.value,true))input.value=''}
 strip.append(back,actions);body.append(form,nav,status,content)
 host.querySelector('.bot-head').after(strip,body)
 host.addEventListener('close',close)
 window.addEventListener('b4r:clear-drafts',close)
 window.addEventListener('b4r:action-saved',e=>{
  if(host.open&&!body.hidden&&hub)open(hub.provider?(hub.tab==='offers'?'offers':'give'):(hub.tab==='matches'?'find':'requests'),e.detail.op==='approve_referral'?e.detail.id:null)
 })
 close();open.command=command
 return open
}
