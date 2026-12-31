import {teamRoom} from './team-room.js'
import {runs} from './lab.js'
import {matchBuilders,matchProjects,skills} from './teammates.js'
import {publicDemo,samples} from './public-demo.js'

function el(tag,text,cls){
 const item=document.createElement(tag)
 if(text!=null)item.textContent=text
 if(cls)item.className=cls
 return item
}
function link(text,href,cls){
 const item=el('a',text,cls)
 item.href=href
 return item
}
function control(text,fn,cls){
 const item=el('button',text,cls)
 item.type='button'
 item.onclick=fn
 return item
}
function empty(title,description,cta,href){
 const block=el('section',null,'inbox-empty')
 block.append(el('h2',title),el('p',description),link(cta,href,'b4-cta'))
 return block
}
const roleCount=(n,word)=>n+' '+word+(n===1?'':'s')
function activity(parent){
 const head=el('div',null,'inbox-section')
 head.append(el('h2','Agent activity'),link('Inspect agent handoffs →','#mission'))
 const log=el('ol',null,'message-log')
 log.setAttribute('aria-label','Recent agent activity')
 for(const run of runs.slice(0,20)){
  const row=el('li')
  const name=el('div')
  name.append(el('strong',run.name))
  if(run.detail)name.append(el('small',run.detail))
  row.append(name,el('span',run.status),el('time',new Date(run.at).toLocaleTimeString()))
  log.append(row)
 }
 parent.append(head,el('p','Events from this tab. Open Agents for the network diagram, timing and traces.'))
 if(log.children.length)parent.append(log)
 else parent.append(empty('No runs in this tab','Run a skill match or inspect the agent network to start a trace.','Try a match','#home/match'))
 const details=el('div',null,'inbox-actions')
 details.append(link('My agent','#agent'),link('My exchanges','#agent/exchanges'),link('Scout communication','#workspace/messages'),link('Scout run history','#workspace/runs'))
 parent.append(details)
}
export function showMessages(root,data,{act,referrals,retry}){
 const frame=el('section',null,'inbox-page')
 const menu=el('nav',null,'inbox-menu')
 menu.setAttribute('aria-label','Message categories')
 const pane=el('div',null,'inbox-pane')
 const discussions=el('div')
 teamRoom(discussions,data,act,root)
 const threads=data.referrals?.threads||[]
 const overview=el('div',null,'inbox-overview')
 const intro=el('div')
 intro.append(el('h2','Inbox'),el('p','Follow team discussions and referral conversations.'))
 overview.append(intro,link('Open opportunity map','#world','inbox-map-link'))
 root.append(overview)
 const requested=location.hash.split('/')[1]
 const tab=requested||(threads.length&&!discussions.childElementCount?'referrals':'team')
 for(const [key,label] of [['team','Team discussions'],['referrals','Referral chats'],['agents','Agent activity']]){
  const item=link(label,'#messages/'+key)
  if(key==='referrals'&&threads.length)item.append(el('span',threads.length,'inbox-count'))
  if(key===tab)item.setAttribute('aria-current','page')
  menu.append(item)
 }
 menu.append(link('My agent →','#agent'))
 frame.append(menu,pane)
 root.append(frame)
 if(tab==='agents'){
  activity(pane)
 }else if(data.unavailable){
  pane.append(el('h2','Conversations unavailable'),el('p','We could not reach the team service. Try again or open Agent activity to see the runs in this tab.'),control('Try again',retry,'b4-cta'))
 }else if(tab==='referrals'){
  if(threads.length)pane.append(referrals())
  else pane.append(empty('No introductions yet','Requests and screening questions appear here. Chat opens after both people approve the introduction.','Browse referrals','#referrals'))
 }else if(discussions.childElementCount){
  pane.append(discussions)
 }else{
  pane.append(empty('Start with a project','A private discussion opens when a reviewer accepts your application or you accept a contributor. Your team can then post updates and review work together.','Find a project','#projects'))
  pane.querySelector('.inbox-empty').append(link('See a sample discussion','#projects/example-1','profile-account'))
 }
 if(tab!=='agents'&&!data.profile&&!data.unavailable){
  const note=el('div',null,'inbox-note')
  note.append(el('span',publicDemo?'Open the account site for private messages and introductions.':'Use a demo profile to join a project or request a referral.'),link(publicDemo?'Open account inbox':'My profile',publicDemo?'https://build4real-app.onrender.com/#messages':'#profile'))
  pane.append(note)
 }
}

export function showProfile(root,data,{profile,join,account,read}){
 const page=el('section',null,'profile-page')
 const identity=el('div',null,'profile-identity')
 const user=data.profile
 const avatar=el('span',user?Array.from(user.alias)[0].toUpperCase():'','profile-avatar')
 avatar.setAttribute('aria-hidden','true')
 identity.append(avatar)
 if(!user){
  identity.append(el('h2',publicDemo?'Profiles in Build4Real':'Create your profile'),
    el('p',publicDemo?'This preview shows sample reviewers. Create a private profile on the account site to join teams and request referrals.':'Choose a fictional alias for your demo profile. Add skills and availability to find a team. Only opt in if you want to appear in Builders.'),
    publicDemo?link('Open account site','https://build4real-app.onrender.com/#profile','b4-cta'):control('Create profile',()=>join(),'b4-cta'))
 }else identity.append(profile())
 if(!publicDemo)identity.append(control(user?'Account and security':'Sign in with a passkey',account,'profile-account'))
 if(!publicDemo&&user&&read){
  const privacy=el('details')
  const status=el('p')
  status.setAttribute('role','status')
  const download=control('Download profile JSON',async()=>{
   download.disabled=true
   try{
    const current=await read()
    if(!download.isConnected)return
    if(!current.profile||current.profile.expires!==user.expires)throw Error('Your session changed. Reopen My profile.')
    const {alias,skills,availability,sharing,expires}=current.profile
    const memory=current.referrals?.memory
    const matching=memory?{
     skill:memory.skill,years:memory.years,interest:memory.interest,project:memory.project,
     paused:memory.paused,tools:memory.tools,
     skills:memory.skills?.map(({skill,years,enabled,source})=>({skill,years,enabled,source}))
    }:null
    const exportData={version:1,profile:{alias,skills,availability,sharing,expires},matching}
    const url=URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:'application/json'}))
    const file=link('',url)
    file.download='build4real-profile.json'
    privacy.append(file)
    file.click()
    file.remove()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
    status.textContent='Profile export downloaded. Keep it private.'
   }catch{
    if(download.isConnected)status.textContent='Profile export unavailable. Check your session and try again.'
   }finally{download.disabled=false}
  },'profile-account')
  privacy.append(el('summary','Your profile data'),el('p','Download your profile and agent matching preferences. This file can contain private project text.'),download,status)
  identity.append(privacy)
 }
 const details=el('div',null,'profile-work')
 const work=el('section')
 const heading=el('div',null,'inbox-section')
 heading.append(el('h2','My projects'),link('Browse projects →','#projects'))
 work.append(heading)
 const own=(data.projects||[]).filter(p=>p.mine||p.requests?.length)
 if(!own.length)work.append(el('p','Projects you lead and applications you send will appear here.'))
 for(const p of own){
  const row=link('','#workspace/projects','my-project')
  row.append(el('strong',p.name),el('span',p.mine?'Owner · '+p.stage:'Application · '+p.requests[0].state))
  work.append(row)
 }
 const next=el('section')
 next.append(el('h2','Work with others'))
 for(const [title,note,href] of [
  ['My agent','Ask about jobs, review exchanges and see activity.','#agent'],
  ['Builders','Find people by skill and availability.','#builders'],
  ['Messages','See team updates, introductions and agent activity.','#messages'],
  ['My workspace','Manage matching preferences and review applications.','#workspace']
 ]){
  const row=link('',href,'profile-link')
  row.append(el('strong',title),el('span',note))
  next.append(row)
 }
 details.append(work,next)
 page.append(identity,details)
 root.append(page)
}

// Only aggregate counts and timings leave the matcher for the tab's activity log.
export function installMatch({request,logRun}){
 const id=name=>document.getElementById(name)
 const dialog=id('match-dialog'),form=id('match-check'),input=id('match-skill')
 const trace=id('match-trace'),submit=form.querySelector('button')
 let revision=0
 function reset(){
  revision++
  trace.replaceChildren()
  input.value='Python'
  input.setCustomValidity('')
  submit.disabled=false
  trace.removeAttribute('aria-busy')
 }
 function open(){
  if(dialog.open)return
  reset()
  dialog.showModal()
  input.select()
 }
 id('run-match').onclick=open
 dialog.addEventListener('close',()=>{
  reset()
  if(location.hash==='#home/match')history.replaceState(null,'','#home')
 })
 window.addEventListener('b4r:clear-drafts',()=>{dialog.close();reset()})
 input.oninput=()=>input.setCustomValidity('')
 async function run(sample=false){
  const skill=input.value.trim()
  if(!skills(skill).length){input.setCustomValidity('Enter a skill.');input.reportValidity();return}
  const key=++revision
  const start=performance.now()
  trace.setAttribute('aria-busy','true')
  trace.replaceChildren(el('p','Checking available projects and builder profiles…'))
  submit.disabled=true
  try{
   const board=sample?samples():await request()
   if(key!==revision||!dialog.open)return
   const projects=matchProjects({skills:skill},board.projects||[])
   const builders=matchBuilders(board.builders||[],skill,'')
   const elapsed=performance.now()-start
   const example=sample||publicDemo
   const result=roleCount(projects.length,'project')+' · '+roleCount(builders.length,'builder')
   logRun({name:example?'Demo · Team skill match':'Team skill match',status:'Completed',duration:elapsed,detail:result})
   const pipeline=el('ol',null,'match-pipeline')
   for(const [name,value] of [['Skill check',roleCount(skills(skill).length,'skill')],['Projects',projects.length+' matched'],['Builders',builders.length+' matched']]){
    const item=el('li')
    item.append(el('strong',name),el('span',value))
    pipeline.append(item)
   }
   trace.replaceChildren(el('small',(example?'Fictional sample board':'Local project board')+' · '+Math.round(elapsed)+' ms'),pipeline)
   if(projects.length){
    trace.append(el('h3','Open tasks'))
    for(const p of projects.slice(0,3)){
     const row=link('','#projects/'+(sample&&!publicDemo?'example-':'')+encodeURIComponent(p.id),'match-result')
     row.append(el('strong',p.task),el('span',p.name+' · '+p.minutes+' min'))
     trace.append(row)
    }
   }
   if(builders.length){
    trace.append(el('h3','Matching builders'))
    for(const {builder,matched} of builders.slice(0,3)){
     const row=el('div',null,'match-result')
     row.append(el('strong',builder.alias),el('span',matched.join(', ')+' · '+builder.availability))
     trace.append(row)
    }
   }
   if(!projects.length&&!builders.length){
    trace.append(el('p','No open task or listed builder matched “'+skill+'”. Try another skill or browse the board.'))
    if(!example)trace.append(control('Try Python on the sample board',()=>{input.value='Python';run(true)}))
   }
  }catch{
   if(key!==revision||!dialog.open)return
   logRun({name:'Team skill match',status:'Failed',duration:performance.now()-start,detail:'Project board unavailable'})
   trace.replaceChildren(el('p','The board could not be loaded. Try again or check the sample board.'),control('Try sample board',()=>run(true)))
  }finally{
   if(key===revision){submit.disabled=false;trace.removeAttribute('aria-busy')}
  }
 }
 form.onsubmit=event=>{event.preventDefault();run()}
 return open
}
