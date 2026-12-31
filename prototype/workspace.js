import {affiliation} from './assets/decision.js'
import {installScout} from './assets/city-scout.js'
import {officeFor,officeRoute} from './assets/hyderabad.js'
import {teamLink as installCityLink} from './assets/city-team.js'
const closeCityLink=installCityLink(([self,peer],sent)=>window.dispatchEvent(new CustomEvent('cityexchange',{detail:{self,peer,sent}})))
import {mountPersonalAgent,setAgentOwner} from './assets/personal-agent.js'
import {referralExchange} from './assets/referral-exchange.js'
import {installMatch,showMessages,showProfile} from './assets/conversations.js'
import {confirmReferral,pendingNote,rememberNote,finishNote} from './assets/referral-stream.js'
import {startupCatalog,combineCompanies,linkLabel,leadTerms,showEvidence,sourceLibrary,paged} from './assets/startup-catalog.js'
import {companyIcon,indexedIcon} from './assets/company-icon.js'
const browserSearch=true
import {publicDemo,samples,directoryPlaces,browserBrief} from './assets/public-demo.js'
import {installShortcuts} from './assets/workbench.js'
import {selectView,viewLinks} from './assets/navigation.js'
import {approvedBoardJob,directoryMatcher,loadTerms,original,curated,observeDirectory,clearDirectoryPreview} from './site-actions.js'
import {km,withinViewport,nation} from './assets/geo.js'
import {cityPhoto} from './assets/place-labels.js'
import {bookmark} from './assets/plan.js'
import {installExplorer} from './assets/explore.js'
import {accountControls,watchAccount,checkAccount,changedAccount} from './assets/account.js'
import {quickFind} from './assets/quick-find.js'
import {openingViews} from './assets/opening-view.js'
import {flyScout,exploreDistrict,syncDistricts,previewHub,startMap} from './atlas.js'
import {mountGuides} from './assets/companion.js'
import {createRoleDirectory,relatedSearches,guideCounts,indexedRoles,explainJob,privateDeskCommand} from './assets/referral-agents.js'
import {matchBuilders,matchProjects} from './assets/teammates.js'
import {calendar,schedule} from './assets/schedule.js'
import {openDeskMap} from './assets/desk-map.js'
import {agentView,instrument,studio,clearAgentRuns} from './assets/agent-view.js'
import {frequency,scheduleStrip,alertBar,scheduleScope} from './assets/scout-schedule.js'
import {skillSet,forSkill} from './assets/referral-agents.js'
import {skillPanel,skillDetails,sourceNames} from './assets/skill-library.js'
import {questions,outcomes,shortlistReferrals,challenge,draftReply,privateFields,routeDeskQuery,searchRoles,matchGaps,jobPicks,isOpen,toolEnabled} from './assets/referral-agents.js'
import {clearPreview,previewCities,shortlistViewport} from './atlas.js'
import {cities,syncCommunity,flyCity,indiaView,drawRange,focusCountry,viewport,fitPair,clearPair,markPoint} from './atlas.js'
const $=id=>document.getElementById(id)
import {referralBoard,opportunityModes} from './assets/referrals.js'
import {installShell,mountLab,labRoutes,logRun,closeLab} from './assets/lab.js'
import {teamRoom} from './assets/team-room.js'
import {eventTeams} from './assets/event-teams.js'
import {removalConfirmation} from './assets/removal-confirmations.js'
import {renderReferralHome,installActions} from './assets/referral-home.js'
let practice=new URLSearchParams(location.search).get('demo')==='agents'
function newHub(){
 return {provider:false,tab:'matches',demo:()=>{practice=true;draw();document.querySelector('.ref-modes button:last-child')?.click()},clear(){this.scope=null;referralScope=null;this.paint()}}
}
const memberHub=newHub()
let referralScope=null,jobsView=new URLSearchParams(location.search).get('view')==='jobs'
// Keep each tab's public filters when switching modes. Never carry drafts
// across a profile change or put search terms into the URL.
let opportunityState={jobs:{},events:{}}
window.addEventListener('b4r:clear-drafts',()=>{opportunityState={jobs:{},events:{}}})
function referralsFor(company,city){
 practice=false;Object.assign(memberHub,newHub());referralScope={company,city}
 for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()
 if(screen==='referrals')draw()
 else location.hash='referrals'
}
const endpoint='/api/workspace'
let directoryTerms={}
const roleDirectory=createRoleDirectory()
const publicJobs=()=>roleDirectory(roles,directoryTerms)
const skillTerms=loadTerms().then(terms=>directoryTerms=terms)
const capacityNote='Search is busy. Try again in a few seconds or use the map filters.'
let data,screen,loadNumber=0
let country='',worldVersion=0
let area=null,coordinates={}
cities.then(list=>coordinates=list)
function inArea(city,bounds=area){
 const area=bounds
 if(!area)return true
 const point=coordinates[city]
 if(area.radius)return !!point&&km(area.place,point)<=area.radius
 return withinViewport(point,area)
}
function byDistance(a,b){
 if(!area)return 0
 const center={lon:area.center.lng,lat:area.center.lat}
 return km(center,coordinates[a.city])-km(center,coordinates[b.city])
}
function setArea(bounds){
 if(area?.place?.pin&&!bounds?.place?.pin)markPoint(null)
 if(area?.radius&&!bounds){
  selectedPlace=null
  drawRange(null)
  $('nearby').replaceChildren()
  $('global-nearby').replaceChildren()
  $('india-status').textContent='Radius cleared. Search again or select a point.'
 }
 area=bounds
 $('area-scan').setAttribute('aria-pressed',String(!!area))
 $('area-scan').textContent=area?.radius?'Clear radius':area?'Clear area':'Search this area'
}
$('area-scan').onclick=()=>{
 scoutMode('matches')
 closePoint()
 if(area){
  const city=area.place?.key
  if(area.radius&&!city&&country==='IN')indiaView(true)
  setArea(null);hideRoles()
  $('companies').replaceChildren()
  if(city){
   searchedCity=city
   flyCity(city,coordinates[city])
   cityLinks()
  }
  showOpenings();return
 }
 const bounds=viewport()
 if(!bounds)return
 clearPair()
 ++action;searchedCity=cityFilter=eventType='';compare=[]
 hideRoles();$('companies').replaceChildren();$('all-cities').hidden=true
 setArea(bounds)
 showOpenings()
 displayRoles(agentLists[0],'Selected area · Closest city centres first.')
}
const countries=fetch('/assets/countries.json').then(r=>r.json()).catch(()=>({}))
function inCountry(city){
 return city==='Online'?$('include-online').checked:!country||nation(city)===country
}
function countryOptions(list){
 return Object.entries(list).sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([code,c])=>new Option(c.name,code))
}
const node=(tag,text,cls)=>{
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 if(cls)el.className=cls
 return el
}
const para=s=>node('p',s)
const line=s=>node('small',s)
// Reuse one geographic path across previews. No external tiles or geocoding.
let coastPath
function cityPrint([lon,lat]){
 const canvas=node('canvas',null,'city-print')
 canvas.width=800;canvas.height=300
 canvas.setAttribute('aria-hidden','true')
 coastPath??=fetch('/assets/land.geojson').then(res=>res.json()).then(data=>{
  const path=new Path2D()
  for(const {geometry:g} of data.features){
   for(const polygon of g.type==='Polygon'?[g.coordinates]:g.coordinates){
    for(const ring of polygon){
     path.moveTo(ring[0][0],ring[0][1])
     for(const [lon,lat] of ring)path.lineTo(lon,lat)
     path.closePath()
    }
   }
  }
  return path
 }).catch(()=>null)
 coastPath.then(path=>{
  if(!path||!canvas.isConnected)return
  const ctx=canvas.getContext('2d')
  ctx.translate(400,150)
  ctx.save()
  ctx.scale(27*Math.cos(lat*Math.PI/180),-27)
  ctx.translate(-lon,-lat)
  ctx.fillStyle='#234e71';ctx.fill(path,'evenodd')
  ctx.strokeStyle='#65abc5';ctx.lineWidth=.06;ctx.stroke(path)
  ctx.restore()
  ctx.strokeStyle='#acdafa33';ctx.lineWidth=1
  for(let i=-400;i<=400;i+=50){
   ctx.beginPath();ctx.moveTo(i,-150);ctx.lineTo(i,150)
   ctx.moveTo(-400,i);ctx.lineTo(400,i);ctx.stroke()
  }
  for(const r of [178,108,50,15]){
   ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI)
   ctx.strokeStyle='#83efdf88';ctx.lineWidth=2;ctx.stroke()
   ctx.fillStyle=r===15?'#96ffe5':'#6cffe70a';ctx.fill()
  }
 })
 return canvas
}
function monogram(company){
 const badge=node('span',company.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase(),'role-logo')
 badge.setAttribute('aria-hidden','true')
 badge.dataset.tint=String(Array.from(company).reduce((n,c)=>(n*31+c.codePointAt(0))%4,0))
 return badge
}
function companyMark(s){
 const mark=monogram(s.name)
 return s.sector==='Employer job board'||s.checked?indexedIcon(s.name,mark):companyIcon(s,mark)
}
function companyLocation(s){
 const area=s.district?.area||s.lead?.area
 if(!area)return s.city
 return area.toLowerCase().includes(s.city.toLowerCase())?area:area+' · '+s.city
}
function saveCompany(s){
 const detail=[s.city,s.sector,s.directoryOnly?'Directory lead · Unverified':''].filter(Boolean).join(' · ')
 return bookmark({kind:'company',title:s.name,detail,city:s.city,url:s.careers})
}
function button(label,click,primary=false){
 const b=node('button',label,primary?'primary':'')
 b.type='button';b.onclick=click;return b
}
async function request(payload,full=false,timeout=15000){
 if(publicDemo){
  if(payload)throw Error('The public demo is read-only.')
  return samples()
 }
 const url=!full&&!payload&&!['workspace','referrals','messages','agent','mission','studio'].includes(screen)?endpoint+'?community_only=true':endpoint
 const r=await fetch(url,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store',signal:AbortSignal.timeout(timeout)})
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Start the Rust workspace server to use community features.')
 if(payload&&['start','delete'].includes(payload.op)){
  window.dispatchEvent(new Event('b4r:clear-drafts'))
  changedAccount()
 }
 return r.json()
}
async function act(payload,message='Updated.'){
 try{await request(payload);await refresh(message);return true}
 catch(e){await refresh(e.message);return false}
}
function placePicker(select,initial){
 const panel=node('details',null,'place-picker')
 const toggle=node('summary','Find another location by country')
 const picker=node('select');picker.setAttribute('aria-label','Listing country')
 countries.then(list=>{picker.append(...countryOptions(list));picker.value=country||'IN'})
 const input=node('input');input.type='search';input.placeholder='Enter a town, city or village';input.maxLength=85
 input.setAttribute('aria-label','Search Indian locations')
 const status=para('Pick a public place the listing serves. Do not enter a private address.')
 status.setAttribute('role','status')
 let sequence=0
 const find=button('Find places',async()=>{
  const term=input.value.trim(),id=++sequence
  if(term.length<2){status.textContent='Enter at least two letters.';return}
  status.textContent='Looking up places…'
  try{
   const code=picker.value
   const response=Response.json({places:directoryPlaces(await cities,nation,{term,country:code})})
   if(!response.ok)throw Error()
   const {places}=await response.json()
   if(id!==sequence||!panel.isConnected)return
   select.replaceChildren(new Option('Choose a location',''))
   for(const p of places){
    const label=[p.name,p.district,p.region].filter(Boolean).join(', ')+' · '+p.id
    select.append(new Option(label,(code==='IN'?'in:':'world:')+p.id))
   }
   for(const c of initial)select.append(new Option(c,c))
   status.textContent=places.length?'Choose the correct district from the list above.':'No matches. Try a different spelling.'
   if(places.length)select.focus()
  }catch{status.textContent='Local place search unavailable. Try again.'}
 })
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find.click()}}
 input.oninput=()=>{++sequence;select.value='';status.textContent='Find places, then select the matching district.'}
 picker.onchange=()=>{++sequence;select.replaceChildren(new Option('Choose a location',''));input.value='';input.focus()}
 panel.append(toggle,picker,input,find,status)
 return panel
}
async function registerPoints(rows){
 const catalog=await cities
 for(const r of rows){
  const label=r.hub||r.city
  if(label&&/ · \d+$/.test(label)&&Array.isArray(r.point)&&r.point.length===2&&r.point.every(Number.isFinite))catalog[label]=r.point
 }
}
$('editor').addEventListener('close',()=>{
 if(!$('editor').open){
  $('fields').replaceChildren()
  $('fields').onsubmit=null
 }
})
function form(title,description,fields,payload,submit,after){
 const f=$('fields')
 $('form-title').textContent=title
 $('form-error').textContent=''
 f.replaceChildren(para(description))
 const retryId=payload.op==='referral_note'?pendingNote(payload.id):null
 let fresh
 if(retryId){
  const choice=node('label','Send as a new message instead')
  fresh=node('input')
  fresh.type='checkbox'
  choice.prepend(fresh)
  f.append(para('Delivery was not confirmed. Check the chat first. Re-enter the same message to retry without posting twice. Sending as new can create a duplicate.'),choice)
 }
 for(const [name,label,type='text',max=100,initial=''] of fields){
  const l=node('label',label),i=document.createElement(type==='area'?'textarea':type==='select'?'select':'input')
  i.name=name
  if(type==='select'){
   if(payload.op==='save_schedule'){
    if(name==='hours'){
     for(const [hours,title] of Object.entries(frequency))i.append(new Option(title,hours))
     i.value=String(initial)
     i.required=true
    }else{
     i.append(new Option('All cities',''),...initial.map(city=>new Option(city,city)))
    }
    l.append(i);f.append(l);continue
   }
   const prompt={work_mode:'Unspecified',category:'Choose a category',skill:'Choose a skill',job:'Choose a role',topic:'No follow-up question',reason:'Choose a reason',stage:'Choose an outcome'}
   i.append(new Option(prompt[name]||'Choose a city',''),...initial.map(value=>new Option(name==='topic'?questions[value]:value,value)))
   i.required=!['work_mode','topic'].includes(name);l.append(i);f.append(l)
   if(name==='city'||name==='hub')f.append(placePicker(i,initial.filter(c=>!c.includes(' · '))))
   continue
  }
  if(type!=='area')i.type=type
  i.required=name!=='starts'&&(type!=='checkbox'||name!=='sharing')&&!(payload.op==='submit_startup'&&['sector','summary','website'].includes(name))
  if(['agent_memory','edit_profile','save_skill'].includes(payload.op)&&Object.hasOwn(questions,name))i.required=false
  if(payload.op==='report_referral'&&['detail','block'].includes(name))i.required=false
  if(type==='checkbox'){i.checked=!!initial;l.prepend(i)}
  else{
   if(type==='number'){i.min=name==='years'?0:1;i.max=max}else i.maxLength=max
   i.value=initial;l.append(i)
  }
  f.append(l)
 }
 const b=node('button',submit,'primary')
 b.type='submit';f.append(b)
 let noteAttempt
 f.onsubmit=async event=>{
  event.preventDefault()
  if(b.disabled)return
  const v={...payload}
  for(const [key] of fields){
   const i=f.elements.namedItem(key)
   v[key]=i.type==='checkbox'?i.checked:i.type==='number'?i.valueAsNumber:i.value.trim()
   if(payload.op==='save_schedule'&&key==='hours')v[key]=Number(i.value)
   if(payload.op==='save_skill'&&key==='repository'&&f.elements.source.value!=='github')delete v.repository
   if(i.type==='datetime-local')v[key]=i.value?Math.floor(new Date(i.value).getTime()/1000):null
  }
  if(payload.op==='save_schedule'&&v.cities)delete v.city
  if(v.op==='referral_note'){
   const reuse=!!retryId&&!fresh.checked
   if(noteAttempt?.body!==v.body||noteAttempt.reuse!==reuse)
    noteAttempt={body:v.body,reuse,id:reuse?retryId:crypto.randomUUID()}
   v.requestId=noteAttempt.id
  }
  b.disabled=true
  try{
   let saved
   if(['approve_referral','request_referral','respond_screening','referral_note','offer_referral'].includes(v.op)){
    await confirmReferral(async()=>{
     if(v.op==='referral_note')rememberNote(v.id,v.requestId)
     saved=await request(v)
     if(v.op==='referral_note')finishNote(v.id,v.requestId)
     return saved
    })
   }else saved=await request(v)
   $('editor').close();f.replaceChildren()
   await refresh('Saved.')
   if(after)after(saved)
   window.dispatchEvent(new CustomEvent('b4r:action-saved',{detail:{op:v.op,id:v.id}}))
  }catch(e){$('form-error').textContent=e.message}
  finally{b.disabled=false}
 }
 $('editor').showModal()
}
function join(after){
 if(publicDemo){
  const panel=$('editor')
  const details=node('section'),link=node('a','Open account site ↗')
  link.href='https://build4real-app.onrender.com/#profile'
  link.target='_blank';link.rel='noopener noreferrer'
  details.append(node('h2','Create your profile'),para('The public preview is read-only. Use the account site to save preferences and review referrals.'),link,button('Close',()=>panel.close(),true))
  panel.replaceChildren(details)
  panel.showModal()
  return
 }
 const hosted=location.protocol==='https:'
 form('Create a demo profile',(hosted?'This server can lose data on restart. ':'')+'Use fictional details. People can see your alias on projects you publish and applications you send. After seven days, the server deletes your profile, projects, submissions, applications and team messages. You can delete them sooner in Workspace. Add a passkey in Account to sign back in. There is no password reset.',[
 ['alias','Display alias','text',40],['adult','I am 18 or older.','checkbox'],['consent',hosted?'I agree to store this demo profile on the Build4Real server for collaboration.':'I agree to store this demo profile locally for collaboration.','checkbox']
 ],{op:'start'},'Create profile',after)
}
function create(){
 if(!data?.profile)return join(create)
 form('Post a project','Publish one volunteer opening and its first task for other members to see. Use sample material you have permission to share.',[
 ['name','Project name','text',70],['brief','Who will benefit?','area',500],['task','First task','text',120],['skill','Required skill','text',40],['minutes','Time estimate in minutes','number',10080,60],['done','How will you review the work?','area',250],['publish','Publish this brief and my alias.','checkbox']
 ],{op:'create'},'Publish project',()=>location.hash='projects')
}
function apply(p){
 if(!data?.profile)return join(()=>apply(p))
 form('Apply to '+p.name,'Only you and '+p.owner+' can read your application. No contact information is needed.',[
 ['note','How would you approach the first task?','area',400],['confirm','Share this note and my alias with the project owner.','checkbox']
 ],{op:'apply',id:p.id,revision:p.revision},'Send application',()=>location.hash='workspace')
}
function openingLink(p){
 const link=node('a','Opening details','opening-link')
 link.href=new URL('/#projects/'+p.id,location.origin)
 return link
}
function teamLink(label,href){
 const link=node('a',label,'team-link')
 link.href=href
 return link
}
function projectMark(p){
 const mark=node('span',null,'project-mark')
 mark.setAttribute('aria-hidden','true')
 if(p.project)mark.dataset.project=p.project
 return mark
}
function builderAvatar(alias){
 const initials=alias.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toUpperCase()
 const avatar=node('span',initials,'builder-avatar')
 avatar.setAttribute('aria-hidden','true')
 avatar.dataset.tone=alias.codePointAt(0)%5
 return avatar
}
function projectBuilders(p,label){
 const link=teamLink(label,'#builders')
 link.onclick=event=>{
  if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)matchingProject=p.id
 }
 return link
}
function sampleApplication(p){
 const draft=node('details',null,'sample-application')
 const field=node('textarea')
 field.rows=4
 field.maxLength=400
 field.autocomplete='off'
 field.placeholder='I would start by…'
 const label=node('label','How would you approach the first task?')
 label.append(field)
 const hint=line('This is a read-only example. Your draft stays on this page and disappears when you leave.')
 const status=line('')
 status.setAttribute('role','status')
 const copy=button('Copy draft',async()=>{
  try{
   await navigator.clipboard.writeText(field.value.trim())
   status.textContent='Draft copied. Nothing was sent.'
  }catch{
   field.select()
   status.textContent='Use Copy in your browser to copy the selected draft.'
  }
 })
 copy.disabled=true
 field.oninput=()=>{copy.disabled=!field.value.trim();status.textContent=''}
 draft.append(node('summary','Practice applying to '+p.project),hint,label,copy,status)
 return draft
}
let selectedProject=''
function viewProject(p){
 selectedProject=p.id
 location.hash='projects'
}
// Practice openings use only the bundled fictional board and never read a member session.
function exampleDiscussion(brief,p){
 const updates={
  1:['Which date should we show for a swap at 00:15 in Tokyo?','Use the garden’s local date. Please include one test just before midnight and one just after.'],
  2:['I linked each label to its search field. How should I test the result?','Tab through the filters with a screen reader. Each field should announce its label once.'],
  3:['Should one missing plot ID stop the whole import?','Skip that row, keep the valid observations and show the row number in the warning.'],
  4:['Should the importer assume kilometres if the unit is missing?','Please flag the row instead. Test both miles and kilometres before rounding to metres.'],
  5:['I hid the controls in print view. Can you check the supply list?','The items look good. Check a two-page list in black and white before submitting it.'],
  6:['Does “Pine Loop” count as a duplicate of “pine loop”?','Yes. Include both names in the same test file and report one duplicate.']
 }
 const exchange=updates[p.id]
 if(!exchange)return
 const chat=node('section',null,'example-discussion')
 chat.append(node('h3','Sample team discussion'),line('After acceptance · Fictional messages'))
 for(const [i,note] of exchange.entries()){
  const bubble=node('div')
  bubble.append(node('strong',i?p.owner+' · Reviewer':'Sam · Contributor'),para(note))
  chat.append(bubble)
 }
 brief.append(chat)
}
function sampleOpening(){
 return screen==='projects'&&/^#projects\/example-\d+$/.test(location.hash)
}
function openingPage(root,id){
 const back=node('a','← All projects','opening-link')
 back.href='#projects'
 root.append(back)
 const example=sampleOpening()
 const p=example?samples().projects.find(row=>'example-'+row.id===id):data.projects.find(row=>row.id===id&&row.stage==='open')
 if(!p){
  root.append(para('This opening is unavailable. It may have closed or been withdrawn.'))
  return
 }
 const panel=node('article',null,'opening-page')
 const brief=node('div',null,'opening-brief'),aside=node('section',null,'opening-team')
 const identity=node('div',null,'team-identity'),project=node('div')
 project.append(node('strong',p.name),line([p.hub||'No hub listed',p.skill,p.minutes+' min'].join(' · ')))
 identity.append(projectMark(p),project)
 brief.append(identity,node('span','First task','task-caption'),node('h2',p.task),para(p.brief),node('h3','Review criteria'),para(p.done))
 const reviewer=node('div',null,'team-identity'),person=node('div')
 person.append(line(p.mine?'Reviewer · You':'Reviewer'),node('strong',p.owner))
 reviewer.append(builderAvatar(p.owner),person)
 aside.append(reviewer)
 if(example){
  exampleDiscussion(brief,p)
  aside.append(para(p.owner+' reviews '+p.skill+' contributions to '+p.project+'.'),
   para('Try a private application draft. No account is needed and nothing will be sent.'),
   sampleApplication(p),teamLink('Find builders','#builders'))
 }else if(publicDemo){
  aside.append(projectBuilders(p,'View '+p.owner+'’s sample profile'),
   para('In the full app, the reviewer reads your application privately. Once accepted, you can exchange updates and submit work for review.'),
   sampleApplication(p))
 }else if(!p.mine&&!p.requests.length){
  if(data.profile?.skills&&matchProjects(data.profile,[p]).length)
   aside.append(node('p','Matches your listed skill · '+p.skill,'matched-skills'))
  aside.append(para('Only you and '+p.owner+' can see your application. Once accepted, use Team discussion to plan the work and share updates.'),
   button('Apply to join',()=>apply(p),true))
 }else if(p.mine){
  const pending=p.requests.filter(r=>r.state==='pending').length
  aside.append(para(pending?pending+' pending '+(pending===1?'application':'applications')+'. Accept one builder to start a private team discussion.':'Share this opening so builders can apply with a private note.'),
   button(pending?'Review applications':'Manage project',()=>viewProject(p),true),projectBuilders(p,'Find builders'))
 }else{
  aside.append(para(p.requests[0].state==='pending'?'Your application is awaiting review. Team discussion opens when the reviewer accepts.':'You have already applied to this project.'),
   button('View my application',()=>viewProject(p),true))
 }
 const share=node('details')
 const field=node('input')
 field.readOnly=true
 field.value=example?location.href:openingLink(p).href
 field.setAttribute('aria-label','Opening link')
 const status=line(publicDemo||example?'Only the sample project is shared.':browserSearch?'Anyone with access to this demo can open the brief.':'Local demo links work only on this computer. Each browser uses its own session.')
 status.setAttribute('role','status')
 const copy=button('Copy link',async()=>{
  try{
   await navigator.clipboard.writeText(field.value)
   status.textContent=publicDemo||browserSearch?'Link copied.':'Local link copied. It works only on this computer.'
  }catch{
   field.select()
   status.textContent='Select Copy in your browser to copy the opening link.'
  }
 })
 share.append(node('summary','Share opening'),field,copy,status)
 aside.append(share)
 panel.append(brief,aside)
 root.append(panel)
}
// Read through the existing membership-filtered board. Never replace a pending
// update or consent preview. Limit background reads to visible team rooms.
let readingTeam=false,teamPaused=false
function teamSyncControls(root){
  const room=root.querySelector('.team-room')
  if(room){
   const status=node('small','','team-sync')
   const toggle=button('',()=>{teamPaused=!teamPaused;paint()})
   function paint(){
    toggle.textContent=teamPaused?'Resume updates':'Pause updates'
    status.textContent=teamPaused?'Paused':'Checks every 5 seconds outside edits and previews'
   }
   paint()
   room.append(status,toggle)
  }
}
function teamSnapshot(board){
 return JSON.stringify(board.projects.filter(p=>p.requests.some(r=>r.state==='accepted'))
  .map(p=>[p.id,p.revision,p.stage,p.updates]))
}
if(!publicDemo)setInterval(async()=>{
 const room=$('content').querySelector('.team-room')
 if(!room||!['projects','messages'].includes(screen)||document.hidden||readingTeam||teamPaused)return
 const status=room.querySelector('.team-sync')
 const before=data
 const busy=()=>document.querySelector('dialog[open],.event-teams[open]')||$('new').disabled||
  room.querySelector('details[open],select:disabled')||room.querySelector('textarea')?.value
 if(!status||busy())return
 readingTeam=true
 try{
  const next=await request(null,false,8000)
  if(!room.isConnected||data!==before||document.hidden||teamPaused)return
  if(!next.profile||next.profile.expires!==before.profile.expires){
   window.dispatchEvent(new Event('b4r:clear-drafts'))
   location.reload()
   return
  }
  if(busy())return
  if(teamSnapshot(next)!==teamSnapshot(before)){
   const focused=room.contains(document.activeElement)
   data=next
   draw()
   if(focused)$('content').querySelector('.team-room select')?.focus({preventScroll:true})
   $('feedback').textContent='Team discussion updated.'
  }else status.textContent='Checking every 5 seconds'
 }catch{status.textContent='Sync unavailable · Retrying'}
 finally{readingTeam=false}
},5000)
function discussionAction(p){
 // Only the session-authorized team room knows which threads are available.
 const room=$('content').querySelector('.team-room')
 const picker=room?.querySelector('select')
 if(!picker||!Array.from(picker.options).some(o=>o.value===p.id))return
 return button('Open discussion',()=>{
  if(picker.value!==p.id){
   if(picker.disabled){
    $('feedback').textContent='Finish or clear your current team update before switching discussions.'
    room.querySelector('textarea')?.focus()
    return
   }
   picker.value=p.id
   picker.dispatchEvent(new Event('change'))
  }
  const input=room.querySelector('textarea')||picker
  room.scrollIntoView({block:'center'})
  input.focus({preventScroll:true})
 })
}
function card(p){
 const box=node('article'),controls=node('div',null,'buttons')
 const payload={id:p.id,revision:p.revision}
 const doIt=(op,more={})=>act({...payload,op,...more})
 const directory=screen==='projects'
 if(directory){
  box.className='team-card project-card'
  const identity=node('div',null,'team-identity')
  const name=node('div'),meta=node('div',null,'project-meta')
  meta.append(node('span',p.skill,'project-skill'),node('span',p.minutes+' min','project-time'))
  name.append(node('strong',publicDemo?p.project:p.name),meta)
  const stage=node('span',publicDemo?'Sample':p.stage,'project-stage')
  stage.dataset.stage=p.stage
  identity.append(projectMark(p),name,stage)
  const review=node('div',null,'project-review')
  review.append(node('strong','Review criteria'),para(p.done))
  box.append(identity,node('h2',p.task),para(p.brief),review)
 }else{
  box.append(line(p.stage+' · '+p.skill+' · '+p.minutes+' min'),node('h2',p.name),para(p.brief),node('h3',p.task),para(p.done),line('Reviewer · '+p.owner))
 }
 const member=p.requests.find(r=>r.state==='accepted')
 if(p.credit)box.append(para('Contributor · '+p.credit))
 if(!directory&&p.hub)box.append(para('Project hub · '+p.hub))
 if(directory){
  const details=node('div',null,'project-people')
  const reviewer=node('span',null,'project-reviewer')
  if(publicDemo)reviewer.append(projectBuilders(p,'Reviewer · '+p.owner))
  else reviewer.textContent='Reviewer · '+p.owner
  details.append(reviewer)
  if(p.hub)details.append(node('span','Project hub · '+p.hub,'project-location'))
  controls.append(details)
 }
 if(p.stage==='open'){
  const link=openingLink(p)
  if(directory)link.setAttribute('aria-label','Opening details for '+p.task+' in '+p.name)
  controls.append(link)
 }
 if(p.mine&&p.hub)controls.append(button('Remove project hub',()=>doIt('hub',{hub:null})))
 if(p.mine&&!p.hub&&p.stage==='open')controls.append(button('Add project hub',async()=>{
  const options=Object.keys(await cities).filter(c=>!c.includes(' · '))
  if(!options.length){$('feedback').textContent='City list unavailable.';return}
  form('Add project hub','Select a city the project serves. This will appear with your public brief whenever applications are open. Remove it anytime from Workspace.',[
   ['hub','Project city','select',0,options],['confirm','Show this project on the public map.','checkbox']
  ],{...payload,op:'hub'},'Show on map')
 }))
 if(p.mine&&p.stage==='open')controls.append(button('Find builders',()=>{
  matchingProject=p.id
  location.hash='builders'
 }),button('Pause applications',()=>doIt('pause')))
 if(p.mine&&p.stage==='paused')controls.append(button('Reopen',()=>doIt('resume')))
 if(!publicDemo&&!p.mine&&!p.requests.length&&p.stage==='open')controls.append(button('Apply to join',()=>apply(p),true))
 for(const r of p.requests){
  const item=node('div',null,'entry')
  item.append(node('b',r.alias+' · '+r.state),para(r.note))
  if(p.mine&&r.state==='pending'&&p.stage==='open'){
   const actions=node('div',null,'buttons')
   for(const op of ['accept','decline'])actions.append(button(op==='accept'?'Accept':'Decline',()=>{
    if(confirm(op==='accept'?'Accept '+r.alias+'? Other pending applications will be declined.':'Decline this application?'))doIt(op,{request:r.id})
   },op==='accept'))
   item.append(actions)
  }
  if(!p.mine&&['pending','declined'].includes(r.state))item.append(button('Remove application',()=>doIt('withdraw')))
  if(r.evidence)item.append(node('b','Work submitted'),para(r.evidence))
  box.append(item)
 }
 const discussion=directory&&member&&discussionAction(p)
 if(discussion)controls.append(discussion)
 else for(const u of p.updates)box.append(para(u.alias+' · '+u.note))
 if(!directory&&member&&['active','review','shipped'].includes(p.stage)){
  const inbox=node('a','Open team discussion')
  inbox.href='#messages/team/'+member.id
  controls.append(inbox)
 }
 if(member&&['active','review'].includes(p.stage)){
  if(!discussion)controls.append(button('Post update',()=>form('Team update','Visible to you and your teammate. The thread is deleted when either profile is removed.',[['note','Progress or blocker','area',500]],{...payload,op:'update'},'Post update')))
  if(!p.mine&&p.stage==='active')controls.append(button('Submit work',()=>form('Submit work','The owner reviews this against the first task.',[['evidence','Evidence of completed work','area',500]],{...payload,op:'submit'},'Send for review'),true))
  if(p.mine&&p.stage==='review')controls.append(button('Request changes',()=>doIt('revise')),button('Approve and ship',()=>{if(confirm('Mark this project shipped? The evidence stays private.'))doIt('ship')},true))
 }
 if(!p.mine&&member&&p.stage==='shipped')controls.append(button(member.credit?'Hide public credit':'Show my alias on this project',()=>doIt('credit',{share:!member.credit})))
 if(controls.children.length)box.append(controls)
 return box
}
let deskView=null,deskQuery=''
const deskMapOpeners=new WeakMap()
let workspaceReady=Promise.resolve()
function resolveWatch(intent,index){
 const watch=intent?.watch
 if(!watch)return intent
 const places=(watch.cities||[watch.city]).map(name=>index.find(r=>r.city.toLowerCase()===name)?.city)
 if(places.some(city=>!city))return null
 return {...intent,watch:{...watch,...(watch.cities?{cities:places}:{city:places[0]})}}
}
const themeButton=$('workspace-theme')
const accountButton=accountControls($('lab-theme'),()=>join())
$('lab-theme').before(themeButton)
let applyOpening=true,leadSection='',viewOwner
const setOpeningProfile=openingViews(async payload=>{
 const profile=data?.profile
 await request(payload)
 if(screen!=='workspace'||profile?.expires!==data?.profile?.expires)return
 deskView=null
 deskQuery=''
 applyOpening=true
 await refresh('Opening view saved.')
 window.scrollTo({top:0,behavior:'instant'})
})
function applyPreference(){
 const profile=data.profile
 if(viewOwner&&viewOwner!==profile?.expires){
  deskView=null
  deskQuery=''
  leadSection=''
  applyOpening=true
  clearAgentRuns()
 }
 viewOwner=profile?.expires
 setOpeningProfile(profile)
 if(!profile){
  leadSection=''
  applyOpening=true
  return
 }
 if(!applyOpening)return
 applyOpening=false
 const view=profile.workspaceView
 if(deskView)return
 if(view==='jobs'){deskView='Matches';deskQuery='My job picks'}
 else if(view==='inbox')deskView='Inbox'
 else if(view==='offers')deskView='My offers'
 leadSection=['startup','projects'].includes(view)?view:''
}
function useDarkWorkspace(enabled){
 document.body.classList.toggle('night-workspace',enabled)
 document.body.dataset.theme=enabled?'dark':'light'
 $('appearance').textContent=enabled?'Switch to light theme':'Switch to dark theme'
 $('lab-theme').title=$('appearance').textContent
 $('lab-theme').setAttribute('aria-label',$('appearance').textContent)
 themeButton.setAttribute('aria-pressed',String(enabled))
}
installShortcuts(viewLinks)
try{useDarkWorkspace(localStorage.getItem('b4r.workspace.theme')==='dark')}catch{useDarkWorkspace(false)}
themeButton.onclick=()=>{
 useDarkWorkspace(!document.body.classList.contains('night-workspace'))
 try{localStorage.setItem('b4r.workspace.theme',themeButton.ariaPressed==='true'?'dark':'light')}catch{}
}
const deskPlan=()=>deskQuery?routeDeskQuery(deskQuery):null
const consent=text=>['confirm',text,'checkbox']
const refYears=n=>n+' '+(n===1?'year':'years')
function referralLocation(o){
 return o.job.split(' · ').at(-1)
}
function roleSource(o){
 const source=node('div',null,'ref-source')
 if(!o?.source){
  source.append(line('Sample role · Local demo'))
 }else{
  const a=node('a','Employer page ↗')
  a.href=o.source;a.target='_blank';a.rel='noopener noreferrer'
  source.append(line(isOpen(o)?'Indexed · Checked '+checkedDate(o):'Listing unavailable · New introductions paused'),a)
 }
 return source
}
async function referralCatalog(){
 const r=await fetch('/api/referrals/catalog',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!r.ok)throw Error('Cannot load current referral listings. Please refresh.')
 return r.json()
}
function referralDesk(manual=null,hub=null,snapshot=data){
 const desk=node('div',null,'refdesk'),rail=node('div'),panel=node('div',null,'refpanel')
 const {memory:m,offers,threads,blocks=[],reports=[],restricted=false,schedules={},alerts:receipts=[]}=snapshot.referrals||{offers:[],threads:[]}
 const alerts=receipts.filter(hit=>schedules[hit.tool]?.active&&Date.parse(hit.valid_until)>Date.now())
 const rankingOn=toolEnabled(m,'jobs'),referralsOn=toolEnabled(m,'referrals')&&!restricted
 const catalog=roles.filter(r=>r.id.startsWith('curated-'))
 let directory
 const {output:index,metric:catalogMetric}=instrument('Listing freshness',()=>{directory=publicJobs();return directory.index})
 const {lookup}=directory
 const {output:picks,metric:rankingMetric}=instrument('Job matching',()=>jobPicks(index,m))
 const title=r=>[r.company,r.role,r.city].join(' · ')
 const skills=[...new Set([...catalog,...index.filter(r=>!r.cached)].flatMap(r=>r.skills))].sort()
 if(m&&!skills.includes(m.skill))skills.push(m.skill)
 const years=(value=0)=>['years','Years of experience','number',80,value]
 const select=(key,label,items)=>[key,label,'select',0,items]
 function show(name,query=''){
  if(screen==='messages'&&!hub){draw();return}
  if(hub){
   hub.tab=name==='My offers'?'offers':name==='Inbox'?'requests':'matches'
   if(hub.tab==='offers')hub.provider=true
   if(hub.tab==='matches')hub.provider=false
   if(!hub.inline)hub.paint()
   return
  }
  deskQuery=query
  deskView=name
  draw()
  const target=$('content').querySelector('.reftabs [aria-pressed=true]')
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:window.innerWidth<=760?'start':'nearest'})
 }
 async function settings(event){
  const trigger=event.currentTarget
  let notes={}
  if(m){
   trigger.disabled=true
   try{notes=await privateFields(m.revision)}
   catch(e){$('feedback').textContent=e.message;return}
   finally{trigger.disabled=false}
   if(!trigger.isConnected||$('editor').open)return
  }
  const payload=m?{op:'edit_profile',revision:m.revision,replace:false}:{op:'agent_memory'}
  const choices=skills.filter(skill=>!m?.skills?.some(s=>s.skill.toLowerCase()===skill.toLowerCase()))
  form('Personal agent',m?'Editing your keyword keeps your projects, schedules and conversations. Only use fictional details.':'Use fictional details only. Start with one project. You can add more skills later.',[
   ['interest','Role, company or city keyword','text',80,m?.interest||''],select('skill','Primary skill',choices),years(m?.years),
   ['project','What did you build with this skill? Avoid identifying details.','text',400,m?.project||''],
   ...Object.entries(questions).map(([topic,label])=>[topic,label,'text',400,notes[topic]||'']),
   consent(m?'Update my private preferences.':'Allow local job matching, referral checks and private drafts. I can change these in Access.')
  ],payload,'Save preferences',()=>show('Matches'))
  const f=$('fields').elements
  f.skill.value=m?.skill||''
  const group=node('details',null,'evidence-editor')
  group.append(node('summary','Private project notes (optional)'),para('Your agent can draft an exact answer from one note. Each answer needs separate permission to share.'))
  f.project.parentElement.after(group)
  for(const topic of Object.keys(questions))group.append(f.namedItem(topic).parentElement)
  if(m){
   const warning=node('p',null,'schedule-change-warning')
   warning.setAttribute('role','status')
   f.confirm.parentElement.before(warning)
   const changed=()=>{
    f.confirm.checked=false
    payload.replace=f.project.value.trim()!==m.project||f.skill.value!==m.skill||f.years.valueAsNumber!==m.years
    const different=Object.keys(questions).some(k=>f[k].value.trim()!==(notes[k]||''))
    const message=payload.replace?'Changing the primary project, skill or experience withdraws the previous project and its answers from introductions. Approved chats stay open. To restart a pending introduction, close its old request first.':
     different?'Changing an answer withdraws that answer from earlier introductions. Other answers and conversations stay available.':''
    warning.hidden=!message
    warning.textContent=message
    f.confirm.parentElement.lastChild.nodeValue=payload.replace?'The notes belong to this project. Update my profile and withdraw earlier primary disclosures.':
     different?'Save my changes and withdraw the answers I changed.':'Update my private preferences.'
    $('fields').querySelector('[type=submit]').disabled=!payload.replace&&!different&&f.interest.value.trim()===m.interest
   }
   for(const field of f)if(field.name&&field!==f.confirm)field.addEventListener('input',changed)
   changed()
  }
 }
 async function offer(event){
  const trigger=event.currentTarget
  trigger.disabled=true
  let live
  try{live=await referralCatalog()}
  catch(e){$('feedback').textContent=e.message;return}
  finally{trigger.disabled=false}
  if(!trigger.isConnected||$('editor').open)return
  const samples=catalog.map(r=>({job:title(r),skills:r.skills}))
  const payload={op:'offer_referral'}
  form('Offer a referral','Other members can see your referral criteria. Employer affiliation is unverified.',[
   select('job','Role',[]),select('skill','Required skill',[]),['years','Minimum years of experience','number',80,0],
   select('topic','Ask each matching applicant (optional)',Object.keys(questions)),consent('List these criteria and ask the selected question automatically.')
  ],payload,'List offer',()=>show('My offers'))
  const {job,skill,years:limit}=$('fields').elements
  const search=node('input'),preview=node('div',null,'listing-preview')
  search.type='search';search.placeholder='Filter by employer, city, role or skill'
  search.setAttribute('aria-label','Filter roles')
  preview.setAttribute('aria-live','polite')
  job.parentElement.before(search)
  job.parentElement.after(preview)
  const options=new WeakMap()
  function choose(){
   const r=options.get(job.selectedOptions[0])
   payload.listing_key=r?.key
   limit.min=r?.minimum??0;limit.max=r?.maximum??80;limit.value=limit.min
   skill.replaceChildren(...(r?.skills||[]).map(s=>new Option(s,s)))
   skill.disabled=!r
   if(!r){preview.replaceChildren(line((job.options.length-1)+' available roles and examples'));return}
   preview.replaceChildren(node('strong',r.job),roleSource(r))
   if(r.key)preview.append(line(r.minimum==null?'Employer experience range unknown. Check the source.':'Employer range · '+experienceLabel([r.minimum,r.maximum])))
  }
  function filter(key){
   const terms=search.value.trim().toLowerCase().split(/\s+/)
   job.replaceChildren(new Option('Choose a role',''))
   for(const [label,rows] of [['Indexed employer listings',live],['Sample roles',samples]]){
    const group=node('optgroup')
    group.label=label
    for(const r of rows){
     const text=[r.job,...r.skills].join(' ').toLowerCase()
     if(!terms.every(t=>text.includes(t)))continue
     const option=new Option(r.job,r.job)
     options.set(option,r)
     if(key&&r.key===key)option.selected=true
     group.append(option)
    }
    if(group.children.length)job.append(group)
   }
   choose()
  }
  job.onchange=choose
  search.oninput=()=>filter()
  filter()
  search.focus()
 }
 function remove(label,op,id){
  return button(label,()=>{if(confirm(removalConfirmation(label,op)))act({op,id,revision:m?.revision,confirm:true})})
 }
 const blockEffect='Blocking removes all referral chats, requests and outcomes between you, for both people. It hides future matches. Team projects are separate.'
 const formatTime=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 function safety(scope,id,job){
  const menu=node('details',null,'ref-safety')
  const controls=node('div',null,'buttons')
  const report=()=>form('Report member',job+' · A local reviewer sees the role, reason and your note. Aliases and chat are excluded. Reports expire with either demo account.',[
   select('reason','What happened?',['Spam','Harassment','Request for payment','Impersonation','Privacy concern','Misleading listing','Other']),
   ['detail','Note for the reviewer (optional). Omit names, links and contact details.','text',350],
   ['block','Also block this member. '+blockEffect,'checkbox'],
   consent('Send this report for private review.')
  ],{op:'report_referral',scope,id},'Send report',()=>show(scope==='thread'?'Inbox':'Matches'))
  const block=()=>form('Block member?',job+' · '+blockEffect+' To report a problem too, choose Report member first.',[
   consent('Block this member and delete our referral history.')
  ],{op:'block_referral',scope,id},'Confirm block',()=>show(scope==='thread'?'Inbox':'Matches'))
  controls.append(button('Report member',report),button('Block member',block))
  menu.append(node('summary','Safety options'),controls)
  return menu
 }
 function outcome(t,job){
  const bar=node('div',null,'personal-outcome'),info=node('div')
  const current=t.progress
  info.append(node('strong',current?.stage||'Track this introduction'),line('Only you'+(current?' · '+formatTime(current.changed):'')))
  const edit=()=>form('Private outcome',job+' · This only updates your own tracker. It won’t contact anyone or submit an application. Closing the request deletes the record.',[
   select('stage',current?'Current outcome · '+current.stage:'Outcome',current?[...outcomes,'Clear'] : outcomes),
   consent('Update my private tracker.')
  ],{op:'referral_progress',id:t.id,revision:current?.revision},'Save outcome',()=>show('Inbox'))
  bar.append(info,button(current?'Update outcome':'Track outcome',edit))
  return bar
 }
 const {output:matches,metric:referralMetric}=instrument('Referral screening',()=>restricted?[]:shortlistReferrals(offers,threads,m))
 function watchPanel(host,city,tool){
  const scope=Array.isArray(city)?city:[city]
  const title=node('div',null,'city-watch-title')
  title.append(node('span',null,'flow-symbol fs-clock'),node('strong','Watch '+(scope.length>1?scope.length+' cities':scope[0])))
  const types=node('div',null,'city-watch-types')
  const detail=para(''),status=node('small'),action=button('Review schedule',()=>changeSchedule(tool,'edit',action,city,status),true)
  status.setAttribute('role','status')
  function sync(){
   const active=tool==='jobs'?rankingOn:referralsOn
   const saved=schedules[tool],matchesHere=saved?.cities?.length===scope.length&&scope.every(name=>saved.cities.includes(name))
   for(const b of types.children)b.setAttribute('aria-pressed',String(tool===b.dataset.tool))
   const indexed=scope.every(name=>index.some(r=>r.city===name&&!r.cached&&r.skills.length))
   detail.textContent=!m?'Set up a personal agent in Workspace to get private alerts.':
    !active?'Resume matching and enable this tool in Access.':
    !indexed?'Some selected cities have no current listings eligible for scheduled checks.':
    tool==='jobs'?'Match your skill and experience against indexed jobs here.':'Check for eligible referral offers here using your profile and keyword.'
   status.textContent=saved?(saved.paused?'Paused':saved.active?'Current':'Suspended')+' · '+frequency[saved.hours]+' · '+(saved.city||'All cities'):''
   action.hidden=!active||!indexed
   action.textContent=!saved?'Review schedule':matchesHere?'Edit schedule':'Review change'
  }
  for(const [key,name] of [['jobs','Jobs'],['referrals','Referrals']]){
   const toggle=button(name,()=>{tool=key;sync()})
   toggle.dataset.tool=key
   types.append(toggle)
  }
  const top=node('div',null,'city-watch-top')
  top.append(title,types)
  const footer=node('div',null,'city-watch-bottom')
  footer.append(status,action)
  host.append(top,detail,footer)
  sync()
 }
 async function openMap(mode,terms=[],watch=null,onReturn=null){
  const [names,points]=await Promise.all([countries,cities])
  if(!desk.isConnected||document.querySelector('dialog[open]'))return
  const jobRow=(r,reasons)=>({
   city:r.city,company:r.company,title:r.role+' · '+r.company,source:r.url,
   label:(r.cached?'Cached · ':'')+'Checked '+checkedDate(r),
   detail:reasons?.join(' · ')||r.skills.join(' · ')||'Check skills with the employer.'
  })
  const sets={
   roles:index.map(r=>jobRow(r)),
   picks:picks.map(({r,reasons})=>jobRow(r,reasons)),
   referrals:matches.filter(isOpen).map(o=>({
    city:referralLocation(o),title:o.job.split(' · ').slice(0,2).join(' · '),source:o.source,offer:o.id,
    detail:o.skill+' · Minimum '+refYears(o.minimum),label:o.source?'Indexed role':'Demo example'
   }))
  }
  if(terms.length){sets.filtered=lookup(terms).map(r=>jobRow(r));mode='filtered'}
  openDeskMap({mode,sets,points,nation,names,country,goToCity:mapCityButton,monogram,watch,watchPanel,rankingOn,referralsOn,onReturn,review:id=>{
   show('Matches')
   const target=[...document.querySelectorAll('.refpanel [data-match]')].find(b=>b.dataset.match===id)
   if(target){target.scrollIntoView({block:'center'});target.focus({preventScroll:true})}
   else $('feedback').textContent='That referral is no longer available. Refresh your matches.'
  }})
 }
 deskMapOpeners.set(desk,async (request,back)=>{
  const intent=resolveWatch(request,index)
  if(!intent)return false
  await openMap(intent.map,intent.terms,intent.watch,back)
  return $('desk-map').open
 })
 const byOffer=new Map(offers.map(o=>[o.id,o]))
 const active=t=>t.eligible!==false&&isOpen(byOffer.get(t.offer))
 const waiting=t=>active(t)&&byOffer.get(t.offer)?.topic&&!t.decision
 const mine=offers.filter(o=>o.mine),pending=threads.filter(t=>active(t)&&!t.mine&&(!waiting(t)||!t.provider)).length
 const replies=threads.filter(t=>waiting(t)&&!t.provider).length
 const disclosures=threads.filter(t=>!t.provider&&['share','withdrawn'].includes(t.decision))
 const sharedCount=disclosures.filter(t=>t.decision==='share').length
 const current=deskView||(threads.length?'Inbox':'Matches')
 const plan=hub?null:deskPlan()
 if(screen==='messages'&&!hub){renderThreads(threads);return panel}
 if(hub){
  const scope=hub.scope
  const within=o=>!scope||o?.job.split(' · ')[0]===scope.company&&o.job.endsWith(' · '+scope.city)
  const filtered=threads.filter(t=>!!t.provider===hub.provider&&within(byOffer.get(t.offer)))
  if(hub.pendingOpen&&filtered.some(t=>t.id===hub.pendingOpen&&t.peer)){hub.tab='inbox';hub.pendingOpen=null}
  const eligible=matches.filter(within)
  const jobs=picks.filter(({r})=>!r.cached&&!sampleRole(r)&&(!scope||r.company===scope.company&&r.city===scope.city))
  return renderReferralHome({hub,node,button,panel,profile:snapshot.profile,m,skills:skillSet(m),restricted,referralsOn,rankingOn,
   filtered,eligible,jobs,mine,index,byOffer,waiting,active,settings,offer,join,publicDemo,renderThreads,renderOffers,referralRow,
   refresh:async step=>{
    let fresh
    let source=' · Using saved job feeds'
    await step('Refresh openings',async()=>{
     await roleData
     if(location.origin==='http://127.0.0.1:8746'&&!publicDemo){
      try{
       const result=await checkBoards()
       source=result.cached?' · Recent board snapshot':' · Job boards refreshed'
      }catch{source=' · Board refresh unavailable, using saved feeds'}
     }
     await updateRoles()
     return {openings:publicJobs().index.filter(r=>!r.cached&&!sampleRole(r)).length}
    })
    await step('Read offers',async()=>{
     fresh=await request(null,true)
     if(snapshot?.profile?.expires!==fresh?.profile?.expires||m.revision!==fresh.referrals?.memory?.revision)throw Error('Profile changed. Please reload.')
     return {offers:fresh.referrals.offers.filter(o=>!o.mine&&within(o)&&isOpen(o)).length}
    })
    await step('Check eligibility',()=>{
     const refs=fresh.referrals
     return {matches:refs.restricted?0:shortlistReferrals(refs.offers,refs.threads,refs.memory).filter(within).length}
    })
    if(hub.inline)hub.snapshot=fresh
    else if(screen==='referrals'&&data===snapshot)data=fresh
    else throw Error('Please run again.')
    return source+feedWarning
   },ask:()=>openActions(hub.provider?'give':'find')})
 }
 const agent=agentView({metrics:[catalogMetric,rankingMetric,referralMetric],online:!!m,paused:m?.paused,restricted,rankingOn,referralsOn,pending,replies,cityCount:new Set(index.map(r=>r.city)).size,show,openMap})
 const search=node('form',null,'desk-search'),query=node('input'),run=node('button')
 search.setAttribute('role','search')
 search.setAttribute('aria-label','Workspace agent')
 query.type='search'
 const fitHint=()=>{query.placeholder=query.clientWidth<200?'Search roles…':'Find a role, city or approval'}
 fitHint()
 new ResizeObserver(fitHint).observe(query)
 query.setAttribute('aria-label','Ask your workspace agent')
 query.autocomplete='off'
 query.maxLength=120
 query.value=deskQuery
 search.classList.toggle('has-results',Boolean(deskQuery))
 query.required=true
 run.type='submit'
 run.setAttribute('aria-label','Run workspace search')
 const mapAction=button('Map',()=>openMap(matches.length?'referrals':picks.length?'picks':'roles'))
 mapAction.title='Map jobs and referrals'
 mapAction.setAttribute('aria-label','Map jobs and referrals')
 mapAction.className='desk-map-action'
 search.append(query,mapAction,run)
 const examples=node('div',null,'desk-examples')
 const suggestions=[replies?'Review questions':pending?'Pending approvals':'Python roles',rankingOn?'My job picks':'Hyderabad roles',threads.some(t=>t.peer)?'My chats':referralsOn?'Explain matches':'Vijayawada roles']
 const submit=sample=>{query.setCustomValidity('');query.value=sample;search.requestSubmit()}
 for(const sample of suggestions)examples.append(button(sample,()=>submit(sample)))
 quickFind({search,query,index,lookup,dictionary:directoryTerms,pending,replies,alerts:alerts.length,picks:picks.length,rankingOn,signedIn:!!data.profile,submit})
 search.onsubmit=event=>{
  event.preventDefault()
  const intent=routeDeskQuery(query.value)
  if(!intent){
   query.setCustomValidity('Use a read-only search, such as “My inbox” or “Python roles”. Actions require your review.')
   query.reportValidity()
   return
  }
  const resolved=resolveWatch(intent,index)
  if(!resolved){
   query.setCustomValidity('Choose a city in the current job index. Open Map to see available cities.')
   query.reportValidity()
   return
  }
  if(resolved.map){openMap(resolved.map,resolved.terms,resolved.watch);return}
  show(intent.view,query.value.trim())
 }
 query.oninput=()=>query.setCustomValidity('')
 const remaining=offers.filter(o=>isOpen(o)&&!o.mine&&!threads.some(t=>t.offer===o.id))
 const searchResult=plan?.filter==='roles'?lookup(plan.terms):null
 function manageAccess(){
  if(hub){$('bot').close();location.hash='workspace';return}
  const tab=desk.querySelector('.access-tab')
  tab.click();tab.focus({preventScroll:true})
  tab.scrollIntoView({block:'center'})
 }
 async function changeSchedule(tool,action,trigger,city='',feedback=$('feedback')){
  const current=schedules[tool],label=tool==='jobs'?'job':'referral'
  const base={tool,revision:m.revision}
  const done=()=>{
   if(city){
    $('desk-map').close('saved')
    const tab=$('content').querySelector('.access-tab')
    if(tab&&tab.getAttribute('aria-pressed')!=='true')tab.click()
   }
   const target=$('content').querySelector('[data-schedule='+tool+'] button')
   if(city)target?.closest('.schedule-card')?.scrollIntoView({block:'center'})
   target?.focus({preventScroll:true})
  }
  if(action==='remove'){
   form('Remove '+label+' schedule?', 'This deletes its run history and alerts. You can still check manually.',[consent('Delete this schedule and its results.')],{...base,op:'remove_schedule'},'Remove schedule',done)
   return
  }
  if(action==='pause'){
   const paused=!current.paused
   form((paused?'Pause':'Resume')+' '+label+' checks?',paused?'Pause this schedule and hide its alerts. Your preferences, previous runs and other schedules stay in place.':'Check the current index again and resume at your saved frequency.',[consent(paused?'Pause these checks.':'Resume these private checks.')],{...base,op:'pause_schedule',paused},paused?'Pause schedule':'Resume schedule',done)
   return
  }
  trigger.disabled=true
  let rows
  try{rows=await referralCatalog()}
  catch(e){feedback.textContent=e.message;return}
  finally{trigger.disabled=false}
  if(!trigger.isConnected||$('editor').open||city&&!$('desk-map').open)return
  const locations=[...new Set(rows.map(r=>r.job.split(' · ')[2]).filter(Boolean))].sort()
  const locked=city?(Array.isArray(city)?city:[city]):null
  if(locked?.some(place=>!locations.includes(place))){
   feedback.textContent='There are no eligible listings here now. Refresh your workspace to check the index.'
   return
  }
  const note='The local server checks the current employer index using your skill and experience.'+
   (tool==='jobs'?' Keyword matches appear first.':' Offers must also match your keyword. Employer affiliation is unverified.')+
   ' Samples and cached listings are excluded. The first check runs shortly after you save.'+
   (city?' The check uses your profile across '+(locked.length>1?'these cities':'this city')+'. Map search terms do not apply.':'')
  const payload={...base,op:'save_schedule'}
  form((current?'Edit':'Schedule')+' '+label+' checks',note,[
   select('city','City',locations),select('hours','Check frequency',current?.hours||24),
   consent('Run until I stop this schedule or my demo profile expires. Keep alerts in Workspace.')
  ],payload,current?.paused?'Save and resume':'Save schedule',done)
  scheduleScope($('fields'),current,locations,locked,payload,label)
 }
 function accessPanel(){
  const panel=node('section',null,'access-panel')
  panel.setAttribute('aria-label','Agent permissions')
  const tools=node('section',null,'access-tools'),notes=node('section',null,'access-notes')
  const heading=(title,info)=>{
   const head=node('div',null,'access-heading')
   head.append(node('h3',title),line(info))
   return head
  }
  const permissionRows=[
   ['jobs','Job matching','Rank roles by skill, experience and keyword.','jobs'],
   ['referrals','Referral checks','Find eligible offers in Workspace and on the map.','members'],
   ['drafts','Private drafts','Use one project note to prepare an answer for your review.','screen']
  ]
  const enabled=permissionRows.filter(([key])=>m?.tools?.[key]).length
  tools.append(heading('Tool permissions',!m?'Setup required':m.paused?'Paused':enabled+' of 3 enabled'))
  const notice=line(m?.paused?'Paused. These settings apply when you resume.':restricted?'Referral access is restricted for this profile.':'Each disclosure needs approval. Turning a tool off suspends its schedule.')
  notice.className='access-notice'
  notice.setAttribute('role','status')
  for(const [key,label,description,icon] of permissionRows){
   const row=node('div',null,'access-row')
   const copy=node('div')
   copy.append(node('strong',label),para(description))
   row.append(node('span',null,'flow-symbol fs-'+icon),copy)
   if(m){
    const toggle=button('',async()=>{
     if(panel.hasAttribute('aria-busy'))return
     const next=!m.tools[key]
     const draft=query.value
     panel.setAttribute('aria-busy','true')
     notice.textContent='Saving…'
     let result
     try{result=await request({op:'set_tool',revision:m.revision,tool:key,enabled:next,confirm:true})}
     catch(e){
      panel.removeAttribute('aria-busy')
      notice.textContent=e.message+' Refresh before trying again.'
      return
     }
     if(!desk.isConnected)return
     const restoreFocus=document.activeElement===toggle
     await refresh()
     if(data?.referrals?.memory?.revision!==result.id)return
     const updated=$('content').querySelector('.access-panel')
     if(!updated)return
     const field=$('content').querySelector('.desk-search input')
     if(field)field.value=draft
     updated.querySelector('.access-notice').textContent=label+(next?' enabled.':' disabled.')+(m.paused?' The scout is still paused.':' Your other settings are unchanged.')
     if(restoreFocus)updated.querySelector('[data-tool='+key+']').focus({preventScroll:true})
    })
    toggle.className='permission-toggle'
    toggle.dataset.tool=key
    toggle.setAttribute('role','switch')
    toggle.setAttribute('aria-label',label)
    toggle.setAttribute('aria-checked',String(m.tools[key]))
    toggle.append(node('span'))
    row.append(toggle)
   }
   tools.append(row)
  }
  if(m)tools.append(notice)
  notes.append(heading('Private notes',m?m.topics.length+' saved':'Owner only'))
  const help=para('Manage individual answers without closing a conversation.')
  notes.append(help)
  if(disclosures.length){
   const review=button('My shared answers',()=>show('Inbox','My shared answers'))
   review.className='access-note'
   review.append(line(sharedCount+' shared'))
   notes.append(review)
  }
  if(!m){
   help.textContent='Only your saved words can be used for drafts. Review every answer before another member sees it.'
   notes.append(button(data.profile?'Configure scout':'Create demo profile',data.profile?settings:()=>join(),true))
  }else{
   for(const topic of Object.keys(questions)){
    const saved=m.topics.includes(topic)
    const shares=threads.filter(t=>!t.provider&&!t.record&&t.decision==='share'&&byOffer.get(t.offer)?.topic===topic).length
    const title=topic[0].toUpperCase()+topic.slice(1)
    const item=button('',async()=>{
     item.disabled=true
     let words
     try{words=saved?(await privateFields(m.revision,topic,true))[topic]:''}
     catch(e){notice.textContent=e.message;return}
     finally{item.disabled=false}
     if(!item.isConnected||$('editor').open)return
     const effect=shares?'Changing or deleting this note withdraws it from '+shares+' '+(shares===1?'request.':'requests.')+' People may already have read it.':'This note stays private until you approve sharing it.'
     const done=()=>$('content').querySelector('[data-note='+topic+']')?.focus({preventScroll:true})
     form(title+' note',effect+' Conversations and approvals stay in place. Use fictional details.',[
      ['body',questions[topic],'text',400,words],
      consent(shares?'Save the new note and withdraw the previous answer.':'Save this private note.')
     ],{op:'edit_note',revision:m.revision,topic},'Save note',done)
     const body=$('fields').elements.body
     const submit=$('fields').querySelector('[type=submit]')
     body.oninput=()=>{submit.disabled=body.value.trim()===words}
     body.oninput()
     if(saved){
      const discard=button('Delete note',()=>form('Delete '+topic+' note?',effect+' This cannot be undone.',[consent('Remove this note and withdraw its shared answers.')],{op:'delete_note',revision:m.revision,topic},'Delete note',done))
      discard.className='discard-note'
      $('fields').append(discard)
     }
     body.focus()
    })
    item.className='access-note'
    item.dataset.note=topic
    item.dataset.saved=String(saved)
    item.append(node('span',title),line(shares?'Shared · '+shares:saved?'Private':'Add'),node('span',null,'flow-symbol fs-note'))
    notes.append(item)
   }
  }
  panel.append(tools,notes)
  if(m)panel.append(scheduleStrip({schedules,enabled:{jobs:rankingOn,referrals:referralsOn},onChange:changeSchedule}))
  return panel
 }
 const library=skillPanel({m,skills,threads,picks,matches,rankingOn,referralsOn,questions,form,button,node,consent,refYears,settings,
  setup:data.profile?settings:()=>join(),signedIn:!!data.profile})
 // Keep candidate information in the owner view. Telemetry gets only counts
 // and pass/fail results, never projects, notes or referral messages.
 const activeSkills=skillSet(m)
 const normalizeSkill=s=>s.trim().toLowerCase().replace(/[?!.,]+$/g,'')
 const roleIds=new Set(index.map(r=>r.id))
 const requested=new Set(threads.map(t=>t.offer))
 const evaluations=[
  ['Listing integrity',index.length?roleIds.size===index.length&&index.every(r=>r.id&&!sampleRole(r)&&r.url.startsWith('https://')):null,'Unique indexed roles with secure employer links. Samples excluded.'],
  ['Ranking boundary',rankingOn?(picks.length?picks.every(({r})=>roleIds.has(r.id)&&activeSkills.some(s=>r.skills.some(k=>normalizeSkill(k)===normalizeSkill(s.skill))&&(!r.years||(s.years>=r.years[0]&&s.years<=(r.years[1]??80))))):null):!picks.length,rankingOn?'Each pick must be indexed and match an enabled skill and any stated experience range.':'Matching is off. No personal picks should be returned.'],
  ['Referral eligibility',referralsOn?(matches.length?matches.every(o=>!o.mine&&!requested.has(o.id)&&isOpen(o)&&activeSkills.some(s=>s.skill===o.skill&&s.years>=o.minimum&&s.years<=(o.maximum??80))):null):!matches.length,referralsOn?'No self-referrals or duplicate requests. Checks the skill and experience range.':'Referral checks are off. No offers should be shortlisted.'],
  ['Approval gate',threads.length?threads.every(t=>!t.peer||(t.mine&&t.theirs)):null,'A connected introduction must have approvals from both members.']
 ]
 function createCandidate(){
  join(()=>document.querySelector('.scout-switch [data-view=profile]')?.click())
 }
 function candidateView(switchTo){
  const root=node('div',null,'candidate-space')
  const a=data.profile
  const identity=node('section'),work=node('section')
  const badge=node('div',null,'candidate-id')
  if(a)badge.append(monogram(a.alias))
  const name=node('div')
  name.append(node('h3',a?.alias||'Candidate profile'),line(a?(a.sharing?'Listed in Builders':'Private profile'):'Guest session · Use fictional details only'))
  badge.append(name)
  identity.append(badge)
  if(a){
   const tags=node('div',null,'candidate-tags')
   for(const skill of (a.skills||'').split(',').map(s=>s.trim()).filter(Boolean))tags.append(node('span',skill))
   identity.append(tags,para(a.availability||'Add your availability to your profile.'),button('Edit candidate profile',editProfile))
  }else identity.append(para('Create your local profile, then add skills, experience and a project for your agent to use.'),button('Create demo profile',createCandidate,true))
  const goal=node('section')
  goal.append(node('h3','Matching preferences'),line(m?(m.paused?'Paused':'Saved to profile'):'Not configured'))
  if(m){
   goal.append(para('Looking for “'+m.interest+'”'))
   for(const s of activeSkills){
    const row=node('div',null,'candidate-skill')
    const count=picks.filter(p=>p.skills.includes(s.skill)).length
    row.append(node('strong',s.skill),line(refYears(s.years)+(rankingOn?' · '+count+(count===1?' pick':' picks'):'')))
    goal.append(row)
   }
  }else goal.append(para('Choose a role keyword, a primary skill and your years of experience.'))
  if(a)goal.append(button(m?'Edit preferences':'Set up my agent',settings,true))
  work.append(node('h3','Project evidence'),line('Private until you approve sharing'))
  if(m){
   const proof=node('div',null,'project-proof')
   proof.append(node('strong',m.skill),para(m.project))
   work.append(proof)
   work.append(button('Manage skill evidence',()=>switchTo('skills')))
  }else work.append(para('Add a project when setting up your agent. It can use saved evidence to draft answers for your review.'))
  const owned=data.projects.filter(p=>p.mine)
  if(owned.length){
   const list=node('details')
   list.append(node('summary','Published projects ('+owned.length+')'))
   for(const p of owned)list.append(node('strong',p.name),para(p.brief),line([p.task,p.skill].filter(Boolean).join(' · ')))
   work.append(list)
  }
  root.append(identity,goal,work)
  return root
 }
 const hero=studio({
  candidateView,evaluations,skillCount:activeSkills.length,threadCount:threads.length,sharedCount,
  connected:threads.filter(t=>t.peer).length,
  library,rail,
  agent,metrics:[catalogMetric,rankingMetric,referralMetric],roles:index,picks,offers:remaining.length,access:accessPanel(),rankingOn,referralsOn,
  scope:[data.profile?.expires,m?.revision,restricted].join('/'),manual,pending,replies,query:plan?.terms,filtered:searchResult?.length,
  canMatch:!!m,paused:m?.paused,restricted,hasProfile:!!data.profile,setup:data.profile?settings:createCandidate,search,examples,show,openMap,
  warning:feedWarning.replace(/^\s*·\s*/,''),
  runAgain:async root=>{
   const old=data
   const message=$('feedback')
   try{
    const [snapshot]=await Promise.all([request(),updateRoles()])
    if(screen!=='workspace'||!root.isConnected||data!==old)return
    if(snapshot.profile?.expires!==old.profile?.expires){
     clearAgentRuns()
     deskView=null;deskQuery=''
     await refresh('Session changed.')
     return
    }
    const draft=query.value
    data=snapshot
    message.textContent=''
    const next=referralDesk(Symbol())
    const focused=root.querySelector('.scout-run')===document.activeElement||document.activeElement===document.body
    const editing=document.activeElement===query
    next.querySelector('.desk-search input').value=draft
    desk.replaceWith(next)
    if(focused)next.querySelector('.scout-run').focus({preventScroll:true})
    if(editing)next.querySelector('.desk-search input').focus({preventScroll:true})
   }catch{
    if(!root.isConnected)return
    message.dataset.ok='false'
    message.textContent='The scout could not refresh. Showing previous results. Try again.'
   }
  }
 })
 const actions=node('div',null,'desk-actions')
 if(data.profile){
  const compact=button(m?'Edit preferences':'Set up my agent',settings,true)
  compact.classList.add('settings-compact')
  actions.append(compact)
  if(!restricted&&current==='My offers')actions.append(button('Offer a referral',offer))
 }
 else actions.append(button(publicDemo?'Open account setup':'Create profile',()=>join(),true))
 if(pending&&current!=='Inbox')actions.append(button('Review inbox',()=>show('Inbox'),true))
 const tabs=node('div',null,'reftabs')
 for(const [label,count] of [['Matches',matches.length],['Inbox',threads.length],['My offers',mine.length]]){
  const b=button((label==='Matches'?(m?'Referral offers':'Explore'):label)+' ',()=>show(label))
  b.append(node('span',String(label==='Matches'&&!m?index.length:count)))
  b.setAttribute('aria-pressed',String(label===current));tabs.append(b)
 }
 if(m&&rankingOn){
  const jobs=button('Job picks ',()=>show('Matches','My job picks'))
  jobs.append(node('span',String(picks.length)))
  jobs.setAttribute('aria-pressed',String(plan?.filter==='picks'))
  if(plan?.filter==='picks')tabs.firstChild.setAttribute('aria-pressed','false')
  tabs.prepend(jobs)
 }
 const tools=node('div',null,'ref-tools')
 tools.append(tabs,actions)
 panel.append(tools)
 if(restricted)panel.append(node('p','A reviewer restricted referrals on this demo profile. You can still search job listings and manage your preferences.','desk-filter'))
 if(deskQuery){
  const scope=node('div',null,'desk-filter')
  scope.append(node('span','Results for “'+deskQuery+'”'),button('Clear search',()=>show(current)))
  panel.append(scope)
 }
 function row(name,detail){
  const item=node('div',null,'refrow')
  item.append(node('h3',name),para(detail));panel.append(item);return item
 }
 const preview=node('article',null,'role-preview')
 preview.id='role-preview'
 preview.setAttribute('aria-label','Role details')
 preview.setAttribute('aria-live','polite')
 const narrow=matchMedia('(max-width: 960px)')
 let selectedRole
 function queueRole(r){
  const item=node('div',null,'queue-item')
  const pick=button('',()=>select(true))
  pick.className='queue-pick'
  const title=node('span',null,'queue-name')
  title.append(node('strong',r.role),node('span',r.company))
  pick.append(employerMark(r),title,node('span',r.city,'queue-city'))
  pick.setAttribute('aria-expanded','false')
  pick.setAttribute('aria-controls',preview.id)
  item.append(pick)
  panel.append(item)
  function select(user){
   if(user&&selectedRole===pick&&narrow.matches){
    pick.setAttribute('aria-expanded','false');preview.remove();selectedRole=null;return
   }
   selectedRole?.setAttribute('aria-expanded','false')
   selectedRole=pick
   pick.setAttribute('aria-expanded','true')
   const point=coordinates[r.city]
   const location=node('div',null,'preview-place')
   if(point)location.append(cityPrint(point))
   location.append(node('strong',r.city),line(point?'City centre · Natural Earth':'City'))
   const source=node('a',r.board?'View job ↗':'Employer careers ↗','source-link')
   source.href=r.url;source.target='_blank';source.rel='noopener noreferrer'
   const body=node('div',null,'preview-body')
   body.append(node('h2',r.role),para(r.company))
   if(r.skills.length){
    const skills=node('div',null,'role-facts')
    for(const s of r.skills)skills.append(node('span',s))
    body.append(skills)
   }
   if(r.checked)body.append(line((r.cached?'Cached · ':'')+'Checked '+checkedDate(r)))
   const links=node('div',null,'preview-links')
   links.append(source)
   if(point)links.append(mapCityButton(r.city))
   body.append(links)
   preview.replaceChildren(location,body)
   placePreview()
   if(user&&!narrow.matches&&preview.getBoundingClientRect().top<0)preview.scrollIntoView({block:'nearest'})
  }
  if(!selectedRole&&!narrow.matches)select(false)
 }
 function placePreview(){
  if(narrow.matches){
   if(selectedRole&&preview.parentNode!==selectedRole.parentNode)selectedRole.parentNode.append(preview)
  }else if(selectedRole){
   if(preview.parentNode!==rail)rail.prepend(preview)
  }else panel.querySelector('.queue-pick')?.click()
 }
 function roleRow(r,reasons,scheduled=false){
  const item=row(r.role,r.company+' · '+r.city)
  item.classList.add('role-row')
  item.prepend(employerMark(r))
  const links=node('div',null,'role-links')
  const a=node('a',r.board?'View job ↗':'Careers ↗');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer'
  const map=mapCityButton(r.city)
  map.title=map.textContent
  if(Object.hasOwn(coordinates,r.city))links.append(map)
  links.append(a)
  const facts=reasons||r.skills
  if(facts.length){
   const tags=node('div',null,'role-facts')
   for(const fact of facts)tags.append(node('span',fact))
   item.append(tags)
  }
  if(r.checked)item.append(line((r.cached?'Cached · ':'')+'Checked '+checkedDate(r)))
  if(rankingOn&&!scheduled&&r.checked&&!sampleRole(r)){
   const detail=node('details',null,'role-fit')
   const label=node('summary','Check my match')
   detail.append(label)
   detail.ontoggle=()=>{
    while(detail.lastChild!==label)detail.lastChild.remove()
    if(!detail.open)return
    const report=explainJob(r,m)
    if(!report)return
    detail.append(node('strong',report.matched?'Included in job picks':'Outside job picks'))
    for(const note of report.notes)detail.append(line(note))
    detail.append(line('Local profile check only. Referral criteria are separate.'))
   }
   item.append(detail)
  }
  item.append(links)
  return item
 }
 function listRoles(results,render){
  const list=node('div')
  panel.append(list)
  let shown=0
  const next=button('Show more roles',()=>{
   const end=Math.min(shown+8,results.length)
   const start=list.lastChild
   for(;shown<end;shown++)list.append(render(results[shown]))
   const first=start.nextElementSibling
   if(shown<results.length)list.append(next)
   else next.remove()
   if(first){first.tabIndex=-1;first.focus({preventScroll:true})}
  })
  next.className='more-opportunities'
  for(;shown<Math.min(8,results.length);shown++)list.append(render(results[shown]))
  if(shown<results.length)list.append(next)
 }
 function referralRow(o,group){
  const entry=forSkill(m,o.skill)
  if(!entry)return
  const criteria=o.skill+' · Minimum '+refYears(o.minimum)+' · You have '+refYears(entry.years)
  const item=group?node('div',null,'alert-offer'):row(o.job,criteria)
  if(group){
   const label=node('div',null,'alert-offer-label')
   label.append(node('span',null,'flow-symbol fs-members'),node('b','Referral available'))
   item.append(label,line(criteria))
   group.append(item)
  }else item.append(roleSource(o))
  if(o.topic)item.append(line('Optional follow-up · '+questions[o.topic]))
  item.append(button('Review match',async event=>{
   const trigger=event.currentTarget
   let project=entry.project
   if(entry.record){
    trigger.disabled=true
    try{project=(await skillDetails(m.revision,entry.record,'preview')).project}
    catch(error){$('feedback').textContent=error.message;return}
    finally{trigger.disabled=false}
    if(!item.isConnected||$('editor').open)return
   }
   form('Review referral request',o.job+' · '+affiliation(o),[consent('Share this project and experience with the provider.')],{op:'request_referral',id:o.id,revision:m.revision,record:entry.record},'Send request',()=>show('Inbox'))
   const preview=node('div',null,'evidence-preview')
   preview.append(line('Your answer · '+refYears(entry.years)),node('strong','What did you build with '+o.skill+'?'),para(project))
   if(entry.record)preview.append(line('Source · '+sourceNames[entry.source]+'. Only the text above and your experience are shared.'))
   if(o.topic)preview.append(line('Follow-up notes are excluded. You can review the question after sending.'))
   $('fields').firstChild.after(roleSource(o),preview)
  },true))
  if(!group)item.append(mapCityButton(referralLocation(o)))
  item.append(safety('offer',o.id,o.job))
  item.querySelector('button.primary').dataset.match=o.id
 }
 if(plan?.filter==='alerts'){
  // A job and several providers can refer to the same posting. A shared
  // careers URL alone is insufficient to group roles under one heading.
  const groups=new Map()
  for(const hit of alerts){
   const key=JSON.stringify([hit.job,hit.url])
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(hit)
  }
  const empty=Object.values(schedules).some(s=>s.active)?'New results will appear here after your next scheduled check.':'Enable a schedule in Access to check for new matches while you are away.'
  const summary=row(alerts.length?'Scheduled matches':'No unread matches',alerts.length?alerts.length+' unread '+(alerts.length===1?'alert':'alerts')+' across '+groups.size+(groups.size===1?' opening.':' openings.')+' Scouts only check listings. You decide who to contact.':empty)
  function markRead(rows,label,primary=false){
   const read=button(label,async()=>{
    read.disabled=true
    await act({op:'read_alerts',confirm:true,revision:m.revision,ids:rows.map(x=>x.id)},'Alerts marked read.')
   },primary)
   return read
  }
  if(alerts.length)summary.append(markRead(alerts,'Mark '+alerts.length+' read',true))
  if(m)summary.append(button('Manage schedules',manageAccess))
  for(const batch of groups.values()){
   const hit=batch.find(x=>x.tool==='jobs')||batch[0]
   const pick=hit.tool==='jobs'&&picks.find(({r})=>r.id===hit.item&&r.url===hit.url&&title(r)===hit.job)
   const [company,role,city]=hit.job.split(' · ')
   const listing=pick?.r||{company,role,city,url:hit.url,checked:hit.checked}
   const item=roleRow(listing,pick?.reasons||[hit.priority?'Keyword matches':'Related role'],true)
   item.classList.add('scheduled-result')
   for(const alert of batch.filter(x=>x.tool==='referrals')){
    const offer=matches.find(o=>o.id===alert.item&&o.job===alert.job&&o.source===alert.url)
    if(offer)referralRow(offer,item)
   }
   const footer=node('div',null,'alert-foot')
   footer.append(line('Found '+formatTime(batch[0].discovered)))
   if(groups.size>1)footer.append(markRead(batch,'Mark this opening read'))
   item.append(footer)
  }
 }else if(plan?.filter==='disclosures'){
  row('My shared answers',sharedCount+' shared · '+(disclosures.length-sharedCount)+' withdrawn. Only your outgoing screening answers on retained requests appear here. Withdrawing an answer keeps the project summary and chat in place.')
  for(const t of [...disclosures].sort((a,b)=>Number(b.decision==='share')-Number(a.decision==='share')||Date.parse(b.answeredAt)-Date.parse(a.answeredAt))){
   const o=byOffer.get(t.offer)
   const item=row(o?.job||'Referral request',[o?.skill,questions[o?.topic],new Date(t.answeredAt).toLocaleDateString()].filter(Boolean).join(' · '))
   item.classList.add('disclosure-row')
   if(t.decision==='withdrawn'){item.append(line('Withdrawn · A recipient may have read the original answer.'));continue}
   const preview=node('details',null,'role-fit')
   preview.append(node('summary','Review shared answer'))
   preview.ontoggle=()=>{
    preview.querySelector('p')?.remove()
    if(preview.open)preview.append(para(t.evidence))
   }
   item.append(preview,withdrawAnswer(t,o,'My shared answers'))
  }
 }else if(plan?.filter==='picks'){
  if(!m||m.paused)row('Matching is off','Set up or resume matching to see suggested jobs.')
  else if(!rankingOn)row('Job matching is off','You can still search public listings.').append(button('Manage tools',manageAccess))
  else{
   row(picks.length+' suggested '+(picks.length===1?'job':'jobs'),'Based on '+skillSet(m).map(s=>s.skill).join(', ')+'. Listed experience ranges come first. A job pick does not imply a referral offer.'+feedWarning)
   listRoles(picks,({r,reasons})=>roleRow(r,reasons))
  }
 }else if(plan?.filter==='roles'){
  const live=searchResult,samples=searchRoles(catalog,plan.terms,directoryTerms)
  const summary=row(live.length?live.length+' indexed '+(live.length===1?'role':'roles'):'No indexed roles found','Searched '+index.length+' recent listings. Confirm availability at the source.'+feedWarning)
  const related=relatedSearches(plan.terms,directoryTerms,lookup)
  if(related.length){
   const options=node('div',null,'related-skills')
   options.append(node('span','Related searches'))
   for(const {command,target,count,reason} of related){
    const b=button(target+' · '+count,()=>submit(command))
    b.title=reason
    b.setAttribute('aria-description',reason+'. Open a separate search.')
    options.append(b)
   }
   summary.append(options)
  }
  listRoles(live,r=>roleRow(r))
  if(samples.length)row('Referral examples','These sample roles are separate from current job listings.')
  for(const r of samples)roleRow(r)
  const all=button('Browse all opportunities',()=>location.hash='opportunities')
  all.className='more-opportunities'
  panel.append(all)
 }else if(plan?.filter==='explain'){
   const fresh=remaining
  if(!m||m.paused)row('Matching is off','Set up or resume your personal agent to check open offers.')
  else if(!referralsOn)row('Referral checks are off','No offers were compared with your profile.').append(button('Manage tools',manageAccess))
  else{
   row('How your agent matched referrals','Checked '+fresh.length+' offers against “'+m.interest+'” and '+skillSet(m).map(s=>s.skill+' ('+refYears(s.years)+')').join(', ')+'. Excludes your listings and existing requests.')
   for(const o of fresh){
    const gaps=matchGaps(o,m)
    row(o.job,gaps.length?gaps.join(' · '):'Meets all three criteria. Open Referrals to review.')
   }
  }
 }else if(current==='Matches'){
  if(m?.paused)row('Matching is off','Resume your search in Personal agent to see eligible referrals again.')
  else if(!matches.length){
   if(m&&!restricted&&!referralsOn)row('Referral checks are off','Your existing introductions stay in the inbox.').append(button('Manage tools',manageAccess))
   else if(m&&!restricted)row('No matching referrals yet','You can review related openings while you wait for an offer.')
   if(m&&picks.length){
    panel.append(button('Browse '+picks.length+' job picks',()=>show('Matches','My job picks')))
   }else if(!m&&index.length){
    const recent=[...index].sort((a,b)=>Date.parse(b.checked)-Date.parse(a.checked))
    const companies=new Set()
    const unique=recent.filter(r=>!companies.has(r.company)&&companies.add(r.company))
    const limit=data.profile?3:8
    const recentHeading=row('Recently checked roles','Confirm availability with each employer.')
    recentHeading.classList.add('recent-heading')
    const allRoles=node('a','Showing '+Math.min(limit,unique.length)+' employers · Browse directory →')
    allRoles.href='#startups'
    recentHeading.append(allRoles)
    if(!data.profile){
     desk.classList.add('review-desk')
     for(const r of unique.slice(0,8))queueRole(r)
     // Moving the preview changes the desk's own height. Only move on a
     // breakpoint crossing, after the current layout notification has ended.
     let stacked=narrow.matches
     new ResizeObserver(()=>{
      if(stacked===narrow.matches)return
      stacked=narrow.matches
      requestAnimationFrame(()=>{if(desk.isConnected)placePreview()})
     }).observe(desk)
    }else for(const r of unique.slice(0,3))roleRow(r)
   }
   row('Explore sample roles','These examples show the skills you can match on. Check openings with each employer.')
   for(const r of catalog)roleRow(r)
  }
  for(const o of matches)referralRow(o)
 }else if(current==='My offers'){
  renderOffers()
 }else{
  const shown=threads.filter(t=>{
   if(plan?.filter==='outcomes')return t.progress&&(!plan.stage||t.progress.stage===plan.stage)
   if(plan?.filter==='questions')return waiting(t)&&!t.provider
   if(plan?.filter==='pending')return active(t)&&!t.mine&&(!waiting(t)||!t.provider)
   return plan?.filter==='connected'?t.peer:true
  })
  renderThreads(shown)
 }
 function renderOffers(){
  if(!mine.length&&!restricted)row('No offers listed','Offer a referral to review requests from members who meet your criteria.')
  for(const o of mine){
   const item=row(o.job,o.skill+' · Minimum '+refYears(o.minimum))
   item.append(roleSource(o))
   if(o.topic)item.append(line('Automatic question · '+questions[o.topic]))
   item.append(remove('Stop offering','stop_offer',o.id))
  }
 }
 function renderThreads(shown){
  if(!shown.length)row(plan?.filter?'No requests in this view':'No introductions yet',plan?.filter?'Clear the search to see every introduction.':'Incoming and outgoing requests will appear here.')
  for(const t of shown){
   const o=byOffer.get(t.offer)
   const stage=!active(t)&&!t.peer?'Listing or eligibility changed':waiting(t)?(t.provider?'Waiting for a reply':'Question received'):t.peer?'Connected with '+t.peer:t.mine?'Waiting for the other member':t.theirs?'Other member approved':'Review requested'
   const item=row(o?.job||'Referral request',(t.provider?'Incoming':'Outgoing')+' · '+stage)
   if(screen==='messages'&&focusThread===t.id){
    focusThread=null
    item.tabIndex=-1
    requestAnimationFrame(()=>{if(item.isConnected){item.scrollIntoView({block:'start'});item.focus({preventScroll:true})}})
   }
   item.append(roleSource(o))
   if(t.removed)item.append(line('The applicant withdrew this project and its notes.'))
   if(!active(t)&&!t.peer){
    item.append(remove('Close request','close_referral',t.id),safety('thread',t.id,o.job))
    continue
   }
   if(hub&&!t.peer){
    const checklist=node('div',null,'rh-checks')
    const seeker=t.provider?t.theirs:t.mine,employee=t.provider?t.mine:t.theirs
    for(const [label,approved] of [['Job seeker',seeker],['Referrer',employee]]){
     const check=node('span',label+(approved?' approved':' pending'))
     check.dataset.done=String(!!approved);checklist.append(check)
    }
    item.append(checklist)
   }
   const steps=node('ol',null,'intro-progress')
   steps.setAttribute('aria-label','Introduction progress')
   for(const [label,done] of [['Matched',true],...(o?.topic?[[t.decision==='decline'?'Skipped':'Question',!!t.decision]]:[]),['Approval',!!t.peer],['Chat',!!t.peer]]){
    const step=node('li',label,done?'complete':'')
    if(!done&&!steps.querySelector('[aria-current]'))step.setAttribute('aria-current','step')
    if(done)step.append(node('span',' complete','sr'))
    steps.append(step)
   }
   item.append(steps)
   if(!t.removed)item.append(referralExchange(t,o,snapshot.profile,o?.topic?questionCard(t,o):null))
   const controls=node('div',null,'buttons')
   if(t.peer){
    item.append(outcome(t,o.job))
    for(const n of t.notes)item.append(node('p',(n.mine?'You':t.peer)+' — '+n.body,n.mine?'chat-message sent':'chat-message'))
    controls.append(button('Write message',()=>form('Message '+t.peer,'Keep personal contact details out of this conversation.',[['body','Message','text',500],consent('Share with '+t.peer)],{op:'referral_note',id:t.id},'Send message'),true))
   }else if(!t.mine&&!waiting(t))controls.append(button('Approve introduction',()=>form('Approve introduction','Both members must agree before aliases and chat become available. This does not submit a job application.',[consent('Reveal my alias after mutual approval.')],{op:'approve_referral',id:t.id},'Approve',hub?()=>{hub.pendingOpen=t.id;hub.tab='requests';if(!hub.inline)hub.paint()}:undefined),true))
   controls.append(remove('Close request','close_referral',t.id));item.append(controls,safety('thread',t.id,o.job))
  }
 }
 function withdrawAnswer(t,o,query=''){
  return button('Withdraw answer',()=>form('Withdraw this answer?',(o?.job||'Referral request')+' · Your note will disappear from this request. The provider may already have seen it. Both approvals and your conversation will stay in place.',[consent('Withdraw only this answer. Keep my private note.')],{op:'revoke_answer',id:t.id,revision:m.revision},'Withdraw answer',()=>show('Inbox',query)))
 }
 function questionCard(t,o){
  const card=node('section',null,'rx-consent')
  if(t.decision==='share'&&!t.provider){card.append(withdrawAnswer(t,o));return card}
  const task=challenge(o,t)
  if(!task)return null
  const hint=para('Your agent can look up the matching note from your project. Only you will see the draft.')
  hint.setAttribute('role','status')
  const actions=node('div',null,'buttons')
  const preview=button('Preview answer',async()=>{
   preview.disabled=true
   try{
    const draft=await draftReply(task,m.revision)
    if(!card.isConnected||$('editor').open)return
    if(!draft){
     hint.textContent='No matching project note saved. Your agent cannot answer this question. You can skip it and continue.'
     preview.remove()
     const project=forSkill(m,o.skill)
     if(project&&(project.record||null)===(t.record||null)&&!project.topics.includes(task.topic)){
      const save=t.record?{op:'add_skill_note',id:t.id,record:t.record}:{op:'edit_note'}
      hint.textContent='No matching project note saved. Write a private note in your own words or skip this question.'
      actions.prepend(button('Add private note',()=>form('Add a private note',
       o.skill+' · '+task.question+' Save only facts about your own project. You will review the note separately before sharing it.',
       [['body','Your answer','text',400],consent('Save privately for my agent. Keep this request pending.')],
       {...save,revision:m.revision,topic:task.topic},'Save note',()=>show('Inbox'))))
     }
     actions.firstChild.focus()
     return
    }
    form('Review your answer',o.job,[consent('Share only this note with the provider.')],draft.grant,'Share answer',()=>show('Inbox'))
    const answer=node('div',null,'evidence-preview')
    answer.append(line('Source · '+o.skill+' · Your private project note'),node('strong',task.question),para(draft.answer),
     line('Only the provider for this request will see this answer. Both people still need to approve the introduction.'))
    $('fields').firstChild.after(answer)
   }catch(e){hint.textContent=e.message}
   finally{preview.disabled=false}
  },true)
  actions.append(preview,button('Skip question',()=>form('Skip this question?',task.question,[consent('Tell the provider I skipped. Keep my notes private.')],{op:'respond_screening',id:t.id,revision:m.revision,topic:task.topic,decision:'decline'},'Skip and continue',()=>show('Inbox'))))
  if(t.record&&!forSkill(m,o.skill)){
   hint.textContent='This skill is paused. Resume it in Skills or skip this question.'
   preview.remove()
  }else if(m?.paused){
   hint.textContent='Your search is paused. Resume to preview a draft or skip the question now.'
   preview.remove()
  }else if(!toolEnabled(m,'drafts')){
   hint.textContent='Private drafts are off. Enable them in Access or skip this question.'
   preview.remove()
   actions.prepend(button('Manage tools',manageAccess))
  }
  card.append(hint,actions)
  return card
 }
 const status=node('article',null,'agent-status')
 const agentHeader=node('div',null,'agent-header')
 const agentTitle=node('div')
 agentTitle.append(line('Personal agent'),node('h2',m?(m.paused?'Matching paused':rankingOn||referralsOn?'Matching active':'Matching off'):'Ready for setup'))
 agentHeader.append(node('span',null,'agent-mark'),agentTitle)
 status.append(agentHeader)
 if(data.profile)status.append(button(m?'Edit preferences':'Set up my agent',settings,true))
 if(m){
  const rules=node('dl')
  for(const [label,value] of [['Keyword',m.interest],['Primary skill',m.skill],['Experience',refYears(m.years)],...(m.skills?.length?[['Other skills',m.skills.map(e=>e.skill+(e.enabled?'':' (paused)')).join(', ')]]:[]),['Sharing','Ask every time']]){
   rules.append(node('dt',label),node('dd',value))
  }
  const project=node('details')
  project.append(node('summary','Saved project'),para(m.project))
  const toggle=m.paused?'Resume matching':'Pause matching'
  const how=m.paused?'Resume only the tools you enabled in Access.':'Stop new matches, requests and answer drafts. This keeps your notes, active offers, previous disclosures and conversations. Withdraw a shared answer from the inbox.'
  const controls=node('div',null,'buttons')
  controls.append(button(toggle,()=>form(toggle,how,[consent(m.paused?'Resume my enabled tools.':'Pause without deleting my preferences.')],{op:'set_matching',paused:!m.paused,revision:m.revision},toggle)),remove('Forget preferences','forget_memory'))
  status.append(rules)
  if(rankingOn)status.append(button('Review job picks · '+picks.length,()=>show('Matches','My job picks')))
  status.append(project,controls)
 }
 else status.append(para('Choose a keyword and skill, then add a project you can explain. Your agent uses your exact words.'))
 status.append(line('Private matching · No model calls'),agent.activity)
 rail.append(status)
 const tracked=threads.filter(t=>t.progress)
 if(tracked.length){
  const tracker=node('article',null,'ref-tracker')
  tracker.append(node('h2','My outcomes'),line('Private · Select a stage to filter your inbox'))
  for(const stage of outcomes){
   const n=tracked.filter(t=>t.progress.stage===stage).length
   if(!n)continue
   const filter=button(stage,()=>show('Inbox','My '+stage.toLowerCase()))
   filter.append(node('span',String(n)))
   filter.setAttribute('aria-pressed',String(plan?.stage===stage))
   tracker.append(filter)
  }
  rail.append(tracker)
 }
 if(blocks.length||reports.length){
  const records=node('article',null,'ref-receipts')
  records.append(node('h2','Referral safety'),line('Private · Records expire with either profile'))
  for(const b of blocks){
   const entry=node('div')
   entry.append(node('strong','Blocked · '+formatTime(b.created)),line(b.job),button('Unblock',()=>form('Unblock member?',b.job+' · Matching can resume. Deleted messages, requests and outcomes cannot be restored.',[consent('Allow new referral matches.')],{op:'unblock_referral',id:b.id},'Confirm unblock',()=>show('Matches'))))
   records.append(entry)
  }
  for(const r of reports){
   const entry=node('div')
   entry.append(node('strong',r.state==='pending'?'Awaiting review':'Reviewed'),line(r.reason+' · '+formatTime(r.created)),line(r.job))
   records.append(entry)
  }
  rail.append(records)
 }
 if(data.profile)rail.append(profile())
 else rail.append(rowGuide())
 function rowGuide(){
  const guide=node('article')
  guide.append(node('h2','Before you connect'),para('Use fictional profiles only. Employer affiliations are unverified.'),para('Both people approve before aliases appear and chat opens.'))
  return guide
 }
 desk.append(hero)
 if(alerts.length&&plan?.filter!=='alerts')desk.append(alertBar(alerts,()=>show('Matches','Scout alerts')))
 desk.append(panel,rail);return desk
}

function editProfile(){
 const a=data.profile
 if(!a)return
 form('Edit profile','Only opt in if you want your alias, skills and availability to appear in Builders.',[
 ['skills','Skills, separated by commas','text',100,a.skills],['availability','Availability','text',60,a.availability],['sharing','List me in Builders','checkbox',0,a.sharing]
 ],{op:'profile'},'Save profile')
}
function profile(){
 const a=data.profile,box=node('article')
 if(!a){box.append(node('h2','Your workspace'),para('Create a demo profile to post a project or apply to a team.'),button('Create profile',()=>join(),true));return box}
 box.append(node('h2',a.alias),para([a.skills,a.availability].filter(Boolean).join(' · ')||'Add your skills and availability.'),node('small',a.sharing?'Listed in Builders':'Private profile','profile-visibility'),para('Applications and team updates are private to the people involved. Published project briefs are public.'))
 if(a.expires)box.append(node('small','Expires '+new Date(a.expires).toLocaleString()+(a.automatic?' · Automatic deletion after expiry':' · Delete before expiry to remove your data'),'profile-expiry'))
 const controls=node('div',null,'buttons')
 controls.append(button('Edit profile',editProfile),button('Delete demo profile',()=>{
 if(confirm('Delete your profile, owned projects, applications and team updates? This cannot be undone.'))act({op:'delete',confirm:true},'Profile deleted.')
 }))
 box.append(controls)
 return box
}
async function submitStartup(){
 if(!data?.profile)return join(submitStartup)
 const options=Object.keys(await cities).filter(c=>!c.includes(' · '))
 if(!options.length){$('feedback').textContent='City list unavailable.';return}
 form('List a startup','After review, all company details you enter and the review date will be public if approved. Leave out personal contact details. Withdraw anytime in Workspace.',[
  ['name','Company name','text',70],['city','Company city','select',0,options],
  ['careers','Official HTTPS careers page','url',300],
  ['website','Company website (optional)','url',300],
  ['sector','Sector (optional)','text',60],
  ['summary','What does your team build? (optional)','area',240],
  ['work_mode','Work arrangement in this city (optional)','select',0,['On-site','Hybrid','Remote']],
  ['confirm','I am authorized to list this company and agree to publication after review.','checkbox']
 ],{op:'submit_startup'},'Submit for review',()=>location.hash='workspace')
}
function startupPanel(){
 const box=node('article'),s=data.startup
 box.append(node('h2','Your startup'))
 if(!s){box.append(para('Share your official careers page with builders in your city.'),button('List a startup',submitStartup));return box}
 box.append(line('Review status · '+s.state),node('h3',s.name+' · '+s.city),para(s.careers),
 ...[s.website,s.sector,s.summary,s.work_mode].filter(Boolean).map(para),
 button('Withdraw listing',()=>{
  if(confirm('Remove this submission from the directory and review queue?'))act({op:'withdraw_startup',id:s.id},'Listing withdrawn.')
 }))
 return box
}
const categories=['Hackathon','Competition','Meetup','Workshop','Grant','Fellowship','Internship','Job','Conference','Open source']
let events=[],eventVersion=0,eventError=false,eventType='',compare=[]
let eventWarning='',scheduleStamp=''
const eventTime=e=>Date.parse(e.kind==='start'?e.starts:e.deadline)
const eventDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString(undefined,{dateStyle:'medium',timeZone:'UTC'})
async function getSchedule(){
 try{
  const r=await fetch('/assets/events.json',{cache:'no-store',signal:AbortSignal.timeout(5000)})
  if(!r.ok)throw Error()
  const data=await r.json()
  if(!(Date.now()-Date.parse(data.checked)<14*86400000))throw Error()
  return {rows:data.events.filter(e=>freshCheck(e.checked||data.checked)&&/^https:\/\/([a-z0-9-]+\.devpost\.com\/|codeforces\.com\/contest\/\d+)$/.test(e.url)),
   stamp:formatDate(data.checked),warning:data.unavailable.length?'Unavailable feeds · '+data.unavailable.join(', '):''}
 }catch{return {rows:[],warning:'Public schedule unavailable or over 14 days old. Check sources to refresh.',stamp:''}}
}
const formatDate=d=>new Date(d).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
function activeEvents(eligible=inCountry){
 return events.filter(e=>eligible(e.city)&&(e.dateOnly?e.deadline>=new Date().toISOString().slice(0,10):eventTime(e)>Date.now()))
}
function eventCard(e,layout='full'){
 const compact=layout==='preview'||layout==='agenda'
 const card=node('article',null,compact?'entry-'+layout:'opportunity')
 const link=node('a','View organizer page ↗')
 link.href=e.url;link.target='_blank';link.rel='noopener noreferrer'
 const info=node('div',null,'event-identity')
 info.append(line(e.category+' · '+e.city),node('h2',e.name),para(e.organizer))
 card.append(info)
 if(e.themes?.length)info.append(para(e.themes.join(' · ')))
 if(e.kind==='start'){
  card.append(node('b','Starts '+formatDate(e.starts)),line(e.duration+' minutes · Check registration on Codeforces'))
 }else if(e.kind==='submission'){
  const windowText=e.opens===e.deadline?eventDate(e.deadline):eventDate(e.opens)+' – '+eventDate(e.deadline)
  card.append(node('b','Submissions · '+windowText),line('Check exact closing time and eligibility on Devpost'))
 }else{
  if(e.starts)card.append(para('Starts '+formatDate(e.starts)))
  card.append(node('b','Apply by '+(e.dateOnly?eventDate(e.deadline)+' · Check organizer time':formatDate(e.deadline))))
 }
 if(e.source)link.textContent='View on '+e.source+' ↗'
 if(e.cached)card.append(line('Cached · Last confirmed '+formatDate(e.checked)))
 const timing=node('div',null,'event-timing')
 for(const el of [...card.children])if(el!==info)timing.append(el)
 const day=eventDay(e)
 const save=bookmark({kind:'event',title:e.name,detail:[e.category,e.city,eventDate(day)].join(' · '),city:e.city,url:e.url})
 if(!compact){card.append(timing,link,save);return card}
 const date=new Date(day+'T12:00:00Z')
 const short=options=>date.toLocaleDateString('en-GB',{timeZone:'UTC',...options})
 const when=node('time')
 when.dateTime=day
 const action=e.kind==='start'?'Starts':e.kind==='submission'?'Closes':'Apply by'
 when.title=action+' '+eventDate(day)
 const details=node('details'),summary=node('summary','Details')
 summary.setAttribute('aria-label','Details for '+e.name)
 details.append(summary)
 if(e.themes?.length)details.append(info.lastChild)
 details.append(timing)
 const [kind,title,organizer]=info.children
 link.textContent=(e.source||'Organizer')+' ↗'
 link.setAttribute('aria-label',link.textContent+' — '+e.name)
 if(e.cached)organizer.append(' · Cached')
 if(layout==='preview'){
  when.textContent=action+' '+short({day:'numeric',month:'short'})
  const head=node('div',null,'entry-top')
  head.append(kind,when,save)
  card.replaceChildren(head,title,organizer,details,link)
 }else{
  when.append(node('span',short({month:'short'})),node('strong',short({day:'numeric'})))
  const now=new Date()
  const days=(Date.parse(day)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000
  const relative=days===0?'today':days===1?'tomorrow':days>1&&days<8?'in '+days+' days':short({day:'numeric',month:'short'})
  const label=node('span',action+' '+(e.kind==='start'?new Date(e.starts).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):relative),'entry-action')
  organizer.prepend(kind,' · ')
  info.append(title,organizer)
  if(days===0)card.classList.add('due-today')
  card.replaceChildren(when,info,label,link,save,details)
 }
 return card
}
function previewEvents(){
 const city=cityFilter||searchedCity
 const category=agentScope().eventType
 const live=activeEvents().filter(e=>inArea(e.city)&&(!category||category===e.category)&&(!city||e.city===city||(!eventType&&e.city==='Online')))
 live.sort((a,b)=>Number(a.city==='Online')-Number(b.city==='Online'))
 const signature=JSON.stringify([live.slice(0,3),eventError])
 if($('upcoming').rendered===signature){renderComparison();return}
 $('upcoming').rendered=signature
 $('upcoming').replaceChildren(...live.slice(0,3).map(e=>eventCard(e,'preview')))
 if(!live.length)$('upcoming').append(para('No upcoming listings yet.'))
 if(eventError)$('upcoming').append(para('Community listings unavailable.'))
 renderComparison()
}
function focusCompared(city,zoom=true){
 if(!compare.includes(city))return
 searchedCity=city
 cityFilter=''
 if(zoom)flyCity(city==='Online'?null:city,coordinates[city])
 cityLinks()
 showOpenings()
}
function cityStats(city,scope){
 const local={...scope,city,online:false}
 const [jobs,events,projects]=runScopedAgents(local)
 const companies=directory.filter(s=>s.city===city&&inCountry(city)&&inArea(city,scope.area)&&findEmployer(s,local).ok)
 return {city,events,projects,jobs,companies}
}
function comparisonEvidence(stats,scope){
 const details=node('details',null,'pair-evidence')
 details.append(node('summary','Why these counts?'))
 const criteria=[scope.skill,employerLabel(scope),scope.eventType,'Projects up to '+scope.limit+' min','Online events excluded']
 details.append(line(criteria.filter(Boolean).join(' · ')))
 for(const {city,jobs,events,projects,companies} of stats){
  const section=node('section')
  section.append(node('strong',city))
  const groups=[
   ['Matching roles',jobs,r=>[r.role+' · '+r.company,r.url]],
   ['Companies',companies,s=>[s.name,s.careers]],
   ['Local events',events,e=>[e.name,e.url]],
   ['Projects',projects,p=>[p.name+' · '+p.minutes+' min',openingLink(p).href]]
  ]
  for(const [label,rows,describe] of groups){
   if(!rows.length)continue
   const group=node('details')
   group.append(node('summary',label+' ('+rows.length+')'))
   for(const row of rows){
    const [title,url]=describe(row)
    const link=node('a',title+' ↗')
    link.href=url
    link.target='_blank'
    link.rel='noopener noreferrer'
    group.append(link)
   }
   section.append(group)
  }
  if(!section.querySelector('details'))section.append(line('No indexed matches here.'))
  details.append(section)
 }
 return details
}
let comparisonKey=''
function renderComparison(){
 const root=$('comparison')
 if(!compare.length){root.replaceChildren();comparisonKey='';return}
 const scope=agentScope()
 const stats=compare.map(city=>cityStats(city,scope))
 const key=JSON.stringify([stats,scope])
 if(root.childElementCount&&comparisonKey===key)return
 comparisonKey=key
 const count=(rows,label,plural=label+'s')=>rows.length+' '+(rows.length===1?label:plural)
 const cards=stats.map(({city,events,projects,jobs,companies},i)=>{
  const b=button('',()=>focusCompared(city))
  b.setAttribute('aria-pressed',String(city===searchedCity))
  b.append(node('strong',(i?'B':'A')+' · '+city),line(count(companies,'company','companies')+' · '+indexedSummary(jobs)),
   line(count(projects,'project')+' · '+count(events,scope.eventType?.toLowerCase()||'event')))
  return b
 })
 const [a,b]=compare.map(c=>coordinates[c])
 const distance=a&&b?Math.round(km({lon:a[0],lat:a[1]},b)).toLocaleString()+' km apart · ':''
 const evidence=comparisonEvidence(stats,scope)
 evidence.open=!!root.querySelector('.pair-evidence[open]')
 root.replaceChildren(...cards,line(distance+'City centres · Select a city to focus its agents.'),evidence)
}
function showPair(){
 if(compare.length===2&&compare.every(c=>coordinates[c])){
  fitPair(compare.map(city=>({city,point:coordinates[city]})),focusCompared)
 }
}
$('compare-picker').ontoggle=async()=>{
 if(!$('compare-picker').open)return
 const catalog=await cities
 const names=Object.keys(catalog).filter(inCountry).sort((a,b)=>a.localeCompare(b))
 const listed=new Set([...directory.map(s=>s.city),...openings.map(p=>p.hub),...activeEvents().map(e=>e.city)])
 names.sort((a,b)=>Number(listed.has(b))-Number(listed.has(a)))
 const first=compare[0]||searchedCity
 for(const [i,id] of ['city-a','city-b'].entries()){
  const el=$(id)
  el.replaceChildren(...names.map(c=>new Option(c,c)))
  el.value=i?compare[1]||names.find(c=>c!==$('city-a').value):names.includes(first)?first:names[0]
 }
 $('compare-help').textContent=names.length<2?'This filter has fewer than two indexed city centres.':'Cities with listings appear first. No AI request required.'
 $('compare-form').querySelector('button').disabled=names.length<2
}
$('suggest-pair').onclick=()=>{
 const scope=agentScope(),priority=$('pair-priority').value
 const candidates=new Set(Array.from($('city-a').options,o=>o.value))
 const scores=new Map(),breakdown=new Map()
 const lists=runScopedAgents({...scope,city:'',online:false})
 lists.forEach((rows,i)=>{
  if(priority!=='all'&&Number(priority)!==i)return
  for(const row of rows){
   const city=i===2?row.hub:row.city
   if(city==='Online'||!candidates.has(city)||!coordinates[city])continue
   scores.set(city,(scores.get(city)||0)+1)
   if(!breakdown.has(city))breakdown.set(city,[0,0,0])
   breakdown.get(city)[i]++
  }
 })
 const best=[...scores].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).slice(0,2)
 const unit=({all:'matches',0:'roles',1:'events',2:'projects'})[priority]
 const where=scope.area?'selected area':'country filter'
 const reason=best.map(([city,count])=>{
  if(priority!=='all')return city+' ('+count+')'
  const parts=breakdown.get(city).map((n,i)=>n?n+' '+['role','event','project'][i]+(n===1?'':'s'):'').filter(Boolean)
  return city+' ('+parts.join(', ')+')'
 }).join(' · ')
 $('compare-help').textContent=best.length===2?
  'Most '+unit+' in your '+where+' · '+reason+'. Online listings excluded.':
  (reason||'No matching cities')+'. Try another priority or widen your '+where+'.'
 if(best.length===2){
  $('city-a').value=best[0][0]
  $('city-b').value=best[1][0]
 }
}
$('compare-form').onchange=()=>{$('compare-help').textContent='Suggest a pair using your filters or compare your own choices.'}
$('compare-form').onsubmit=e=>{
 e.preventDefault()
 const locations=[$('city-a').value,$('city-b').value]
 compareLocations(locations)
}
function compareLocations(locations){
 if(locations[0]===locations[1]||!locations.every(c=>coordinates[c]&&inCountry(c))){
  $('compare-help').textContent='Choose two different cities within your country filter.'
  return
 }
 const category=eventType
 if(!$('india-panel').hidden)toggleIndia(false)
 else clearCity()
 eventType=category
 $('compare-picker').open=false
 compare=locations
 $('all-cities').hidden=false
 focusCompared(locations[0],false)
 showPair()
 $('city-desk').scrollTop=0
}
async function loadEvents(){
 const n=++eventVersion
 const schedule=getSchedule()
 let rows=[],failed=false
 try{
  const r=publicDemo?Response.json([]):await fetch('/api/opportunities',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)})
  if(!r.ok)throw Error()
  rows=(await r.json()).filter(e=>e.url.startsWith('https://')&&!curated.some(c=>c.url===e.url))
 }catch{failed=true}
 if(n!==eventVersion)return
 await registerPoints(rows)
 if(n!==eventVersion)return
 const feed=await schedule
 if(n!==eventVersion)return
 eventWarning=feed.warning;scheduleStamp=feed.stamp
 const all=new Map()
 for(const e of [...rows,...feed.rows,...curated])all.set(e.url.replace(/\/$/,''),e)
 events=Array.from(all.values()).sort((a,b)=>eventTime(a)-eventTime(b))
 eventError=failed
 if(screen==='discover')showOpenings()
 if(screen==='opportunities'&&$('event-category'))filterEvents()
}
async function submitEvent(){
 if(!data?.profile)return join(submitEvent)
 form('Share an opportunity','Submit a public listing for review. Use local time for dates. Only share official public links.',[
  ['category','Opportunity type','select',0,categories],['name','Title','text',100],['organizer','Organizer','text',80],
  ['city','Location','select',0,['Online',...Object.keys(await cities).filter(c=>!c.includes(' · '))]],['url','Official HTTPS page','url',300],
  ['deadline','Application deadline','datetime-local'],['starts','Start date and time (optional)','datetime-local'],
  ['confirm','I have checked the source and agree to publish these details after review.','checkbox']
 ],{op:'submit_event'},'Submit for review',()=>location.hash='workspace')
}
function eventDay(event){
 const raw=event.kind==='start'?event.starts:event.deadline
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw
 return localDay(new Date(raw))
}
function localDay(d){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function datesForEvents(list){
 const calendar=$('event-dates')
 const dates=new Map()
 for(const item of list){
  const day=eventDay(item)
  dates.set(day,(dates.get(day)||0)+1)
 }
 const state=calendar.dataset
 if(!dates.has(state.day))state.day=''
 const months=[...new Set([...dates.keys()].sort().map(day=>day.slice(0,7)))]
 if(!months.includes(state.month))state.month=months[0]||''
 const today=localDay(new Date())
 const signature=JSON.stringify([state.month,today,[...dates]])
 if(state.signature!==signature){
  state.signature=signature
  calendar.replaceChildren()
  if(state.month){
   const month=new Date(state.month+'-01T12:00:00Z')
   const index=months.indexOf(state.month)
   const move=step=>{
    const target=months[index+step]
    const b=button('',()=>{
     state.month=target
     filterEvents()
     calendar.querySelector('h2').focus({preventScroll:true})
    })
    b.disabled=!target
    b.setAttribute('aria-label',step<0?'Previous month with events':'Next month with events')
    return b
   }
   const head=node('div',null,'month-controls')
   const title=node('h2',month.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}))
   title.tabIndex=-1
   head.append(title,move(-1),move(1))
   const grid=node('div',null,'month-days')
   for(const day of ['Mo','Tu','We','Th','Fr','Sa','Su'])grid.append(line(day))
   const offset=(month.getUTCDay()+6)%7
   for(let i=0;i<offset;i++)grid.append(node('span'))
   const length=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate()
   for(let i=1;i<=length;i++){
    const day=state.month+'-'+String(i).padStart(2,'0')
    const total=dates.get(day)
    const b=total?button(String(i),()=>{state.day=state.day===day?'':day;filterEvents()}):node('span',String(i))
    if(day===today)b.setAttribute('aria-current','date')
    grid.append(b)
    if(!total)continue
    b.dataset.day=day
    b.dataset.count=total
    b.title=eventDate(day)+' · '+total+(total===1?' event':' events')
    b.setAttribute('aria-label',b.title)
   }
   calendar.append(head,grid,node('p','Deadlines and contest starts','month-key'))
  }
 }
 for(const b of calendar.querySelectorAll('[data-day]'))b.setAttribute('aria-pressed',String(state.day===b.dataset.day))
 $('reset-day').hidden=!state.day
 $('reset-day').textContent=state.day?'Clear '+eventDate(state.day)+' ×':''
 $('open-month').hidden=!dates.size
 calendar.hidden=!dates.size
 return state.day?list.filter(e=>eventDay(e)===state.day):list
}
function filterEvents(){
 const kind=$('event-category').value,city=$('event-city').value,q=$('event-search').value.trim().toLowerCase()
 const source=$('event-source').value
 const list=datesForEvents(activeEvents().filter(e=>(!source||e.source===source)&&(!kind||e.category===kind)&&(!city||e.city===city)&&[e.name,e.organizer,e.category,e.city,...(e.themes||[])].join(' ').toLowerCase().includes(q)))
 const {day,month}=$('event-dates').dataset
 Object.assign(opportunityState.events,{kind,city,source,query:$('event-search').value,day,month})
 const signature=JSON.stringify(list)
 if($('events').rendered!==signature){
  $('events').replaceChildren(...list.map(e=>eventCard(e,'agenda')))
  $('events').rendered=signature
 }
 $('event-count').textContent=list.length?list.length+(list.length===1?' opportunity':' opportunities'):'No upcoming matches. Try another category or city.'
 $('event-stamp').textContent=[scheduleStamp?'Checked '+scheduleStamp:'',eventError?'Community listings unavailable.':'',eventWarning].filter(Boolean).join(' · ')
}
function drawEvents(root){
 const saved=opportunityState.events
 const controls=node('div',null,'event-filters')
 for(const [id,label,options] of [['event-category','All categories',categories],['event-city','All locations',['Online',...new Set(activeEvents().map(e=>e.city).filter(c=>c!=='Online'))]]]){
  const select=node('select');select.id=id;select.setAttribute('aria-label',label)
  select.append(new Option(label,''),...options.map(o=>new Option(o,o)))
  const value=id==='event-city'?saved.city:saved.kind
  if(options.includes(value))select.value=value
  select.onchange=filterEvents;controls.append(select)
 }
 const source=node('select');source.id='event-source';source.setAttribute('aria-label','Event source')
 source.append(new Option('All sources',''),new Option('Devpost','Devpost'),new Option('Codeforces','Codeforces'))
 source.value=saved.source||''
 source.onchange=filterEvents
 const sync=button('Check sources',async()=>{
  sync.disabled=true;sync.textContent='Checking…'
  try{
   const r=await fetch('http://127.0.0.1:8748/events',{method:'POST',credentials:'omit',body:'refresh',signal:AbortSignal.timeout(17000)})
   if(!r.ok)throw Error()
   const result=await r.json()
   await loadEvents()
   if(sync.isConnected)$('feedback').textContent=result.cached?'Showing the latest snapshot. Feeds refresh at most once every 10 minutes.':'Checked Codeforces and Devpost.'
  }catch{if(sync.isConnected)$('feedback').textContent='Could not refresh the public schedule.'}
  finally{sync.disabled=false;sync.textContent='Check sources'}
 })
 controls.append(source)
 const search=node('input');search.id='event-search';search.type='search';search.placeholder='Title, organizer or theme'
 search.value=saved.query||''
 search.setAttribute('aria-label',search.placeholder);search.oninput=filterEvents;controls.prepend(search)
 const count=para('');count.id='event-count';count.setAttribute('role','status')
 const cards=node('div');cards.id='events'
 const dates=node('div');dates.id='event-dates'
 dates.dataset.day=saved.day||'';dates.dataset.month=saved.month||''
 dates.setAttribute('role','group')
 dates.setAttribute('aria-label','Filter by deadline or contest start date')
 const list=node('div',null,'agenda-list'),aside=node('aside',null,'agenda-side')
 const status=node('div',null,'agenda-status'),stamp=line('')
 stamp.id='event-stamp'
 const reset=button('',()=>{dates.dataset.day='';filterEvents();count.focus({preventScroll:true})})
 reset.id='reset-day';count.tabIndex=-1
 const toggle=button('Calendar',()=>{
  const open=aside.classList.toggle('month-open')
  saved.open=open
  toggle.setAttribute('aria-expanded',String(open))
 })
 aside.classList.toggle('month-open',!!saved.open)
 toggle.id='open-month';toggle.setAttribute('aria-expanded',String(!!saved.open));toggle.setAttribute('aria-controls','event-dates')
 status.append(count,reset,toggle)
 list.append(cards)
 const refresh=node('div',null,'agenda-refresh');refresh.append(stamp)
 if(!publicDemo&&!browserSearch)refresh.append(sync)
 aside.append(dates)
 root.append(controls,status,aside,list,refresh);filterEvents()
}
let matchingProject=''
function builderOpenings(builder,selected){
 const list=node('div',null,'builder-openings')
 const openings=data.projects.filter(p=>p.stage==='open')
 // Only the fictional board gives each reviewer a unique, fixed name.
 // A shared profile's skills can suggest tasks, never a person's identity.
 const tasks=publicDemo?openings.filter(p=>p.owner===builder.alias):
  selected?[selected]:openings.filter(p=>matchBuilders([builder],p.skill,'').length)
 if(!tasks.length){
  list.append(para('No openings match these skills yet.'),teamLink('Browse projects','#projects'))
  return list
 }
 list.append(node('strong',publicDemo?'Reviews these tasks':selected?'Your opening':'Open tasks for these skills'))
 for(const task of tasks.slice(0,3)){
  const link=openingLink(task)
  link.textContent=task.task
  link.append(line(task.minutes+' min'))
  list.append(link)
 }
 if(tasks.length>3)list.append(teamLink('All projects','#projects'))
 return list
}
function builderFinder(root,cards){
 const tools=node('section',null,'builder-finder')
 const projects=data.projects.filter(p=>(publicDemo||p.mine)&&p.stage==='open')
 const project=node('select'),query=node('input'),when=node('input')
 project.append(new Option(publicDemo?'All tasks':'Choose an open project',''),...projects.map(p=>new Option(publicDemo?p.task:p.name,p.id)))
 const status=para('')
 status.setAttribute('role','status')
 const fields=node('div')
 const search=[['Skills',query,'React, Python']]
 if(projects.length)search.unshift([publicDemo?'Sample task':'Your project',project])
 if(!publicDemo)search.push(['Availability contains',when,'Weekends'])
 for(const [title,control,hint] of search){
  const label=node('label',title)
  if(hint){control.type='search';control.placeholder=hint;control.maxLength=100}
  label.append(control)
  fields.append(label)
 }
 function update(){
  cards.replaceChildren()
  const selected=projects.find(p=>p.id===project.value)
  const rows=matchBuilders(data.builders,query.value,when.value)
  status.textContent=rows.length+' of '+data.builders.length+(publicDemo?' sample reviewers':' shared profiles')
  if(!rows.length&&data.builders.length)status.textContent+=publicDemo?' · Try Python, React or Rust.':' · Try another skill or clear availability.'
  if(!rows.length&&!data.builders.length){
   status.textContent='No shared profiles yet. Add your skills and opt in to appear here.'
  }
  for(const {builder,matched} of rows){
   const row=node('article',null,'team-card builder-card')
   const identity=node('div',null,'team-identity')
   const name=node('div')
   name.append(node('h2',builder.alias),line(builder.availability||'Availability not listed'))
   identity.append(builderAvatar(builder.alias),name)
   row.append(identity)
   const skills=node('ul',null,'builder-skills')
   skills.setAttribute('aria-label','Skills')
   for(const skill of builder.skills.split(/[,;|\n]+/).map(s=>s.trim()).filter(Boolean)){
    skills.append(node('li',skill))
   }
   if(skills.children.length)row.append(skills)
   if(matched.length)row.append(node('p','Matched skills · '+matched.join(', '),'matched-skills'))
   if(publicDemo||selected)row.append(builderOpenings(builder,selected))
   else{
    const more=node('details',null,'builder-matches')
    more.append(node('summary','Find related projects'))
    more.ontoggle=()=>{
     if(more.open&&more.children.length===1&&more.isConnected)more.append(builderOpenings(builder))
    }
    row.append(more)
   }
   cards.append(row)
  }
 }
 query.oninput=()=>{project.value='';update()}
 when.oninput=update
 project.onchange=()=>{
  query.value=projects.find(p=>p.id===project.value)?.skill||''
  update()
 }
 project.value=matchingProject
 matchingProject=''
 const intro=node('section',null,'team-guide')
 const about=node('div')
 about.append(node('h2','Find teammates'),para(publicDemo?
  'Choose a sample task to see its reviewer, or pick a task below to practice applying.':
  'Filter by skills or availability. Share an opening to invite applications. Private discussion starts once you accept a builder.'))
 intro.append(about,teamLink('Browse projects','#projects'),teamLink('Your profile','#profile'))
 tools.append(intro,fields,status)
 if(!publicDemo&&!data.builders.length)tools.append(teamLink('Meet a sample reviewer','#projects/example-1'))
 root.append(tools)
 project.onchange()
}
function suggestedProjects(root){
 if(!data.profile?.skills)return
 const matches=matchProjects(data.profile,data.projects)
 const panel=node('details',null,'builder-finder')
 panel.append(node('summary','Projects matching your skills · '+matches.length),
  para('Only you see these suggestions. Open tasks are ordered by time estimate.'))
 if(!matches.length)panel.append(line('No open tasks match your listed skills yet. Separate skills with commas in Edit profile.'))
 const cards=node('div',null,'cards')
 for(const p of matches)cards.append(card(p))
 panel.append(cards)
 root.append(panel)
}
function projectDirectory(root,list,cards){
 const target=selectedProject
 selectedProject=''
 if(!list.length&&data.projects.length){
  const empty=node('section',null,'team-guide')
  const scopeName=$('country').selectedOptions[0]?.textContent||'this region'
  empty.append(para('No open team projects in '+scopeName+' yet ('+data.projects.length+' open worldwide).'),button('Show worldwide projects',()=>{
   $('include-online').checked=true
   $('country').value=''
   $('country').dispatchEvent(new Event('change'))
  }))
  root.append(empty)
  return
 }
 const guide=node('section',null,'team-guide')
 const description=node('div')
 description.append(node('h2',publicDemo?'Explore a first task':'Working together'),
  para(publicDemo?'Meet a sample reviewer and practice applying. No messages are sent.':
   'Apply with a private note. Once accepted, share team updates and submit work for review.'))
 guide.append(description,teamLink(publicDemo?'Meet reviewers':'Find builders','#builders'),teamLink('Your profile','#profile'))
 root.append(guide)
 for(const p of list){
  const item=card(p)
  cards.append(item)
  if(p.id===target){
   item.tabIndex=-1
   requestAnimationFrame(()=>{
    if(item.isConnected){
     item.scrollIntoView({block:'center'})
     item.focus({preventScroll:true})
    }
   })
  }
 }
}
let personalView=null,focusThread=null
function closePersonal(){personalView?.close();personalView=null}
function draw(){
 closePersonal()
 const root=$('content'),cards=node('div',null,'cards')
 closeLab()
 root.replaceChildren()
 if(Object.hasOwn(labRoutes,screen)){
  mountLab(root,screen,{data,roles:publicJobs().display,events:activeEvents(),projects:data.projects||[],publicDemo})
  return
 }
 if(screen==='agent'){
  personalView=mountPersonalAgent(root,data,{join,act,onRemount:next=>{personalView=next},refer:referralsFor,roles:()=>publicJobs().index,
   review:t=>{focusThread=t.id;location.hash='messages/referrals'},
   ask:()=>$('ask').click()})
  return
 }
 if(screen==='messages'){
  showMessages(root,data,{act,referrals:()=>referralDesk()})
  if(!publicDemo)teamSyncControls(root)
  return
 }
 if(screen==='profile')return showProfile(root,data,{profile,join,account:()=>accountButton.click(),read:()=>request(null,true,8000)})
 if(screen==='workspace'){
  applyPreference()
  if(location.hash==='#workspace/projects'||location.hash.startsWith('#workspace/projects/'))leadSection='projects'
 }
 if(screen==='projects'&&location.hash.startsWith('#projects/'))return openingPage(root,location.hash.slice(10))
 if(screen==='projects'&&!publicDemo&&data.profile){
  eventTeams(root,data.eventTeams,request,act)
  teamRoom(root,data,act)
  teamSyncControls(root)
 }
 if(screen==='referrals'){
  if(!practice){
   memberHub.scope=referralScope
   memberHub.paint=()=>{if(screen==='referrals')draw()}
   root.append(referralDesk(null,memberHub))
   return
  }
  root.append(button('Back to my dashboards',()=>{practice=false;draw()}))
  referralBoard(root,data,publicDemo,referralScope,()=>{referralScope=null;draw()},view=>{deskView=view;location.hash='workspace'},city=>{
   location.hash='discover'
   window.addEventListener('hashchange',()=>exploreHub(city),{once:true})
  })
  return
 }
 if(screen==='opportunities'){
  const rows=publicJobs().display.filter(r=>inCountry(r.city)).sort((a,b)=>Number(sampleRole(a))-Number(sampleRole(b))||Number(!!a.cached)-Number(!!b.cached)||(Date.parse(b.checked)||0)-(Date.parse(a.checked)||0))
  opportunityModes(root,jobsView,value=>{
   if(value===jobsView)return
   jobsView=value;draw()
   root.querySelector('.ref-modes [aria-pressed=true]').focus({preventScroll:true})
  },rows,roleCard,referralsFor,opportunityState.jobs)
  if(!jobsView)drawEvents(root)
  return
 }
 if(screen==='workspace')for(const s of data.submissions||[]){
  const item=node('article')
  item.append(line(s.category+' · '+s.city+' · '+s.state),node('h2',s.name),button('Withdraw opportunity',()=>{
   if(confirm('Remove this opportunity from the directory and review queue?'))act({op:'withdraw_event',id:s.id},'Opportunity withdrawn.')
  }))
  root.append(item)
 }
 if(screen==='workspace'){
  if(leadSection==='startup'){
   const company=startupPanel()
   company.classList.add('lead-company')
   root.prepend(company)
  }
  if(leadSection==='projects'){
   const group=node('section',null,'lead-projects')
   const selectedProject=location.hash.split('/')[2]?.toLowerCase()
   const owned=data.projects.filter(p=>(p.mine||p.requests.length)&&(!selectedProject||p.id===selectedProject))
   const heading=node('div',null,'lead-head')
   heading.append(node('h2',selectedProject?'Project application':'My projects and applications'),
    selectedProject?button('All my projects',()=>location.hash='workspace/projects'):button('Browse projects',()=>location.hash='projects'))
   group.append(heading)
   for(const project of owned)cards.append(card(project))
   if(owned.length)group.append(cards)
   else group.append(para(selectedProject?'This application is unavailable.':'Join a team or post a project to track your work here.'))
   if(!selectedProject)suggestedProjects(group)
   root.prepend(group)
  }
  root.append(referralDesk())
  if(/^#workspace\/(messages|runs|profile|access)$/.test(location.hash)){
   root.querySelector('.scout-switch [data-view="'+location.hash.split('/')[1]+'"]')?.click()
  }
  if(leadSection!=='projects')suggestedProjects(root)
  if(data.profile&&leadSection!=='startup')root.append(startupPanel())
  if(leadSection==='projects')return
 }
 if(screen==='startups'){
  const search=node('input')
  search.type='search';search.placeholder='Company, area, role or skill';search.id='hiring-search';search.setAttribute('aria-label',search.placeholder)
  const evidence=node('select')
  evidence.setAttribute('aria-label','Listing evidence')
  for(const [value,label] of [['','All companies'],['careers','Career links'],['roles','Indexed roles'],['leads','Unverified job links']])evidence.add(new Option(label,value))
  const stats=para('');stats.setAttribute('role','status')
  const select=node('select')
  select.setAttribute('aria-label','Filter startups by city')
  select.append(new Option('All cities',''),...[...new Set(directory.filter(s=>inCountry(s.city)).map(s=>s.city))].sort().map(c=>new Option(c,c)))
  select.onchange=()=>{
   cards.replaceChildren()
   const term=search.value.trim().toLowerCase()
   const fits=directoryMatcher(term,directoryTerms)
   let count=0,samples=0
   const results=[]
   for(const s of directory.filter(s=>inCountry(s.city)&&(!select.value||s.city===select.value))){
    if(evidence.value==='careers'&&s.directoryOnly&&!s.lead.career)continue
    if(evidence.value==='leads'&&!s.lead?.leads?.length)continue
    const base=[s.name,s.sector,s.city,s.district?.area,s.summary,s.work_mode,...leadTerms(s)]
    const companyMatch=fits(base)
    const openings=companyRoles(s).filter(r=>companyMatch||fits([...base,r.role,r.mode],r.skills))
    if(!companyMatch&&!openings.length)continue
    const examples=openings.filter(sampleRole).length
    if(evidence.value==='roles'&&openings.length===examples)continue
    count+=openings.length-examples
    samples+=examples
    results.push({s,openings,examples})
   }
   results.sort((a,b)=>(b.openings.length-b.examples)-(a.openings.length-a.examples))
   paged(cards,results,({s,openings,examples})=>{
    const item=node('article',null,'employer-card'),header=node('div',null,'employer-id')
    const location=[companyLocation(s),s.work_mode,s.sector||new URL(s.careers).hostname]
    header.append(companyMark(s),node('h2',s.name),line(location.filter(Boolean).join(' · ')))
    const activity=node('div',null,'company-openings')
    if(openings.length){
     const details=node('details',null,'job-links')
     details.open=!!term
     details.append(node('summary',roleTotal(openings.length-examples,examples)))
     for(const r of openings){
      const link=node('a',(sampleRole(r)?'Sample · ':'')+r.role+' ↗')
      link.href=r.url;link.target='_blank';link.rel='noopener noreferrer'
      details.append(link,line([r.mode,r.years?experienceLabel(r.years):'Check requirements',...r.skills.slice(0,5)].filter(Boolean).join(' · ')))
     }
     activity.append(details,line(roleStatus(openings.find(r=>!sampleRole(r))||openings[0])))
    }
    if(!openings.length&&s.checked)activity.append(line('Career page checked '+checkedDate(s)+' · No roles indexed'))
    if(s.directoryOnly)activity.append(line('Directory lead · '+s.lead.observed))
    const actions=companyActions(s)
    actions.append(saveCompany(s))
    item.append(header,activity,actions)
    return item
   })
   directorySummary(stats,results.length,count,samples)
   if(feedWarning)stats.append(feedWarning)
   if(!cards.children.length)cards.append(para('No matches. Try another location or keyword.'))
  }
  search.oninput=evidence.onchange=select.onchange
  select.onchange()
  const sync=button('Check job boards',async()=>{
   sync.disabled=true
   $('feedback').textContent='Checking public employer boards…'
   try{
    const result=await checkBoards()
    await updateRoles()
    if(screen!=='startups')return
    await loadDirectory(true)
    if(screen!=='startups')return
    if(sync.isConnected)select.onchange()
    $('feedback').textContent=result.cached?'Refresh limited to once every 10 minutes. Showing the latest snapshot.':result.total+' city-specific postings across all boards.'+feedWarning
   }catch{if(screen==='startups')$('feedback').textContent='Could not refresh. Check the listing dates before applying.'}
   finally{sync.disabled=false}
  })
  const filters=node('div',null,'event-filters');filters.append(search,select,evidence)
  if(!publicDemo&&!browserSearch)filters.append(sync)
  const overview=node('div',null,'directory-overview')
  overview.append(stats,sourceLibrary())
  root.append(filters,overview,cards)
  if(data.startup)root.append(startupPanel())
  return
 }
 if(screen==='builders'){
  builderFinder(root,cards)
 }else{
  // A city is optional at publication. Owners and applicants must still be
  // able to manage their projects or add a hub with a country filter active.
  const list=data.projects.filter(p=>p.mine||p.requests.length||(screen==='projects'&&inCountry(p.hub)))
  if(screen==='projects'&&country&&list.some(p=>!inCountry(p.hub))){
   root.append(node('p','Your own projects and applications are shown across all locations.','project-scope'))
  }
  if(screen==='projects'){
   projectDirectory(root,list,cards)
   if(!list.length&&data.projects.length)return
  }else for(const p of list)cards.append(card(p))
  if(!list.length&&screen==='projects'){
   const empty=node('section',null,'project-start')
   const invitation=node('div',null,'project-invitation')
   const scopeName=country?$('country').selectedOptions[0]?.textContent||country:''
   invitation.append(node('h2','Start a team project'),para(scopeName?'No open team briefs in '+scopeName+' or worldwide yet. Describe one task a teammate could finish, the skills needed and the time it takes.':'No open team briefs yet. Describe one task a teammate could finish, the skills needed and the time it takes.'),button('Find teammates',()=>location.hash='builders',true),button('See a sample project',()=>location.hash='projects/example-1'))
   if(scopeName)invitation.append(button('Switch to Worldwide',()=>{
    $('country').value=''
    $('country').dispatchEvent(new Event('change'))
   }))
   empty.append(invitation)
   const guide=node('ol',null,'brief-guide')
   for(const [label,description] of [['Scope','Choose one deliverable and a time estimate.'],['Invite','Share the opening and review interested builders.'],['Ship','Agree on a handoff and update the project stage.']]){
    const step=node('li')
    step.append(node('strong',label),node('span',description))
    guide.append(step)
   }
   empty.append(guide)
   root.append(empty)
  }else if(!list.length)root.append(para('Your projects and applications will appear here.'))
 }
 root.append(cards)
}
// Private stream messages only invalidate cached referral data. Never execute
// a command from the stream or refresh over an open editor.
let inboxConnection=null
const syncBadge=$('inbox-sync')
function disconnectInbox(){
 inboxConnection?.stop()
 inboxConnection=null
 syncBadge.hidden=true
}
function connectInbox(){
 const inChat=screen==='messages'&&!!document.querySelector('.inbox-menu [href="#messages/referrals"][aria-current]')
 if((!['workspace','referrals','agent'].includes(screen)&&!inChat)||!data?.referrals||document.hidden){disconnectInbox();return}
 if(inboxConnection)return
 let timer,loading=false,dirty=false,stopped=false
 const state=(message,online=false)=>{
  if(stopped)return
  syncBadge.hidden=false
  syncBadge.dataset.online=String(online)
  syncBadge.textContent=message
 }
 if(!window.EventSource){state('Manual refresh');return}
 const source=new EventSource('/api/referrals/stream')
 const abort=new AbortController()
 function schedule(delay=140){
  dirty=true
  if(stopped||loading)return
  clearTimeout(timer)
  timer=setTimeout(reconcile,delay)
 }
 async function reconcile(){
  if(stopped||!dirty)return
  if(document.querySelector('dialog[open]')||document.activeElement.closest('.desk-search')){state('Update pending');return}
  if($('new').disabled){schedule(450);return}
  loading=true
  dirty=false
  const current=data
  try{
   const r=await fetch('/api/referrals',{cache:'no-store',redirect:'error',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(8000)])})
   if(!r.ok)throw Error()
   const next=await r.json()
   if(stopped)return
   if(next&&next.catalog!==current.referrals?.catalog)await updateRoles()
   if(stopped)return
    if(current!==data||document.querySelector('dialog[open],.scout-studio[aria-busy=true]')||document.activeElement.closest('.desk-search')){dirty=true;return}
   if(!next||next.expires!==current.profile?.expires){
    disconnectInbox()
    $('content').replaceChildren()
    data=null
    deskView=null
    await refresh('Session ended.')
    return
   }
   if(JSON.stringify(next)!==JSON.stringify(current.referrals)){
    if(screen==='agent'){current.referrals=next;personalView?.sync();return}
    if(screen==='referrals'||screen==='messages'){current.referrals=next;draw();state('Live inbox',true);return}
    const desk=$('content').querySelector('.refdesk')
    if(desk){
     const selected=document.activeElement
     const wasTab=selected.closest('.reftabs')
     const focused=desk.contains(selected)
     const oldCard=selected.closest('[data-schedule]')
     const priorSkill=desk.querySelector('.skill-row[aria-pressed=true]')?.dataset.skill
     const skillFocus=selected.closest('.skill-library')
     current.referrals=next
     const newDesk=referralDesk()
     const nextSkill=priorSkill&&[...newDesk.querySelectorAll('.skill-row')].find(row=>row.dataset.skill===priorSkill)
     if(nextSkill){
      nextSkill.click()
      const details=newDesk.querySelector('.skill-matches')
      if(details&&desk.querySelector('.skill-matches[open]'))details.open=true
     }
     for(const card of desk.querySelectorAll('[data-schedule]:has(.scout-log[open])')){
      const key=card.dataset.schedule
      const log=newDesk.querySelector('[data-schedule='+key+'] .scout-log')
      if(log)log.open=true
     }
     desk.replaceWith(newDesk)
     if(focused){
      const card=oldCard&&newDesk.querySelector('[data-schedule='+oldCard.dataset.schedule+']')
      const scheduleControl=card?.querySelector(selected.matches('summary')?'summary':'[data-schedule-action='+selected.dataset.scheduleAction+']')
      const sameControl=skillFocus&&[...newDesk.querySelectorAll('.skill-library button,.skill-library a,.skill-library summary')].find(el=>
       el.tagName===selected.tagName&&el.textContent===selected.textContent&&el.getAttribute('aria-label')===selected.getAttribute('aria-label'))
      const destination=wasTab?newDesk.querySelector('.reftabs [aria-pressed=true]'):scheduleControl||sameControl||skillFocus&&nextSkill||syncBadge
      if(destination===syncBadge)destination.tabIndex=-1
      destination.focus({preventScroll:true})
     }
    }
   }
   if(source.readyState===EventSource.OPEN)state('Live inbox',true)
  }catch{
   if(!stopped){state('Retrying sync');dirty=true}
  }finally{
   loading=false
   if(dirty&&!stopped)schedule(syncBadge.textContent==='Retrying sync'?5000:200)
  }
 }
 state('Connecting')
 source.onmessage=event=>{if(event.data==='sync'){if(document.querySelector('dialog[open]')||document.activeElement.closest('.desk-search'))checkAccount();schedule()}}
 source.onerror=()=>state(source.readyState===EventSource.CLOSED?'Manual refresh':'Reconnecting')
 document.addEventListener('close',()=>{if(dirty)schedule()},{capture:true,signal:abort.signal})
 document.addEventListener('focusout',()=>{if(dirty)schedule()},{signal:abort.signal})
 inboxConnection={stop(){stopped=true;clearTimeout(timer);abort.abort();source.close()}}
}
document.addEventListener('visibilitychange',connectInbox)
window.addEventListener('pagehide',disconnectInbox)
window.addEventListener('pageshow',connectInbox)
async function refresh(message=''){
 const n=++loadNumber
 $('new').disabled=true
 $('feedback').dataset.ok='false'
 $('feedback').textContent='Loading…'
 $('content').setAttribute('aria-busy','true')
 try{
  if(sampleOpening()){
   $('content').replaceChildren()
   openingPage($('content'),location.hash.slice(10))
   $('feedback').textContent=''
   return
  }
  // Per-tab activity remains available even if the workspace service is offline.
  if(screen==='messages'&&location.hash==='#messages/agents'){
   $('content').replaceChildren()
   showMessages($('content'),{},{})
   $('feedback').textContent=''
   return
  }
  const timeout=screen==='mission'?4000:screen==='messages'?6500:15000
  const [next]=await Promise.all([request(null,false,timeout),screen==='startups'?Promise.all([loadDirectory(),roleData]):screen==='opportunities'||Object.hasOwn(labRoutes,screen)?Promise.all([loadEvents(),roleData]):['workspace','referrals','messages','agent'].includes(screen)?roleData.then(()=>Date.now()-lastFetched>60000?updateRoles():null):null])
  if(n!==loadNumber)return
  data=next
  watchAccount(next.profile)
  setAgentOwner(next.profile)
  if(screen!=='discover')draw()
  $('new').disabled=false
  $('feedback').dataset.ok=String(message==='Saved.'||message==='Opening view saved.')
  $('feedback').textContent=message
  connectInbox()
 }catch(e){
  if(n!==loadNumber)return
  disconnectInbox()
  closeLab()
  const root=$('content')
  root.replaceChildren()
  $('feedback').textContent=''
  if(screen==='agent'){
   closePersonal()
   personalView=mountPersonalAgent(root,{offline:true},{ask:()=>$('ask').click(),retry:()=>refresh()})
  }else if(screen==='mission'){
   mountLab(root,'mission',{data:{},roles:publicJobs().display,events:activeEvents(),publicDemo})
  }else if(screen==='messages'){
   showMessages(root,{unavailable:true},{retry:()=>refresh()})
  }else{
   $('feedback').textContent=e.name==='TimeoutError'?'The workspace took too long to respond.':e.message
   root.append(button('Try again',()=>refresh(),true))
  }
 }
 finally{if(n===loadNumber)$('content').removeAttribute('aria-busy')}
}
let openings=[],feedVersion=0,cityFilter='',searchedCity=''
let directory=[],directoryVersion=0,directoryNotice='Loading company directory…'
const employerAreas=new Map([
 ['https://krify.com/careers/',{city:'Kakinada',area:'Thimmapuram',point:[82.24927,17.03135],source:'https://krify.com/contact-us/',geo:'https://www.openstreetmap.org/node/5626613457'}],
 ['https://nevatrix.com/careers',{city:'Warangal',area:'Kazipet',point:[79.53074,17.97764],source:'https://nevatrix.com/careers',geo:'https://www.geonames.org/1267354/'}]
])
let roles=[],scouting=false,feedWarning='',lastFetched=0,employers=[],pages=[]
function checkedDate(r){
 return r.checked?new Date(r.checked).toLocaleDateString(undefined,{dateStyle:'medium'}):'Date unavailable'
}
function sampleRole(r){return r.id?.startsWith('curated-')===true}
function indexedSummary(rows){
 const examples=rows.filter(sampleRole).length
 return roleTotal(rows.length-examples,examples)
}
function indexedFirst(a,b){return Number(sampleRole(a))-Number(sampleRole(b))||byDistance(a,b)}
function roleStatus(r){
 return sampleRole(r)?'Sample role · Availability unverified':(r.cached?'Cached · Last confirmed ':'Checked ')+checkedDate(r)
}
function roleTotal(indexed,samples=0){
 return indexed+(indexed===1?' indexed role':' indexed roles')+(samples?' · '+samples+(samples===1?' sample':' samples'):'')
}
function freshCheck(stamp){
 const age=Date.now()-Date.parse(stamp)
 return age>=0&&age<14*86400000
}
async function checkBoards(){
    const response=await fetch('http://127.0.0.1:8748/jobs',{method:'POST',body:'refresh',credentials:'omit',signal:AbortSignal.timeout(35000)})
    if(!response.ok)throw Error()
    return response.json()
}
async function updateRoles(){
 let jobs=[]
 try{
  const catalog=await fetch('/assets/employers.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(r=>r.json())
  pages=catalog.filter(s=>{
   const age=Date.now()-Date.parse(s.checked)
   return age>=0&&age<30*86400000&&s.careers.startsWith('https://')&&Array.isArray(s.jobs)
  })
  for(const s of pages){
   const district=employerAreas.get(s.careers)
   if(district&&district.city===s.city)s.district=district
  }
 }catch{pages=[]}
 try{
  const feed=await fetch('/assets/jobs.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(r=>r.json())
  const missed=feed.boards.filter(s=>!s.available).length
  if(!(Date.now()-Date.parse(feed.checked)<14*86400000))throw Error()
  jobs=feed.jobs.filter(r=>freshCheck(r.checked)&&(!r.deadline||Date.parse(r.deadline)>Date.now())&&approvedBoardJob(r))
  feedWarning=missed?' · '+missed+' boards unavailable':''
 }catch{feedWarning=' · Board feed missing or stale'}
 const pageJobs=pages.filter(s=>Date.now()-Date.parse(s.checked)<7*86400000).flatMap(s=>s.jobs.filter(r=>r.url===s.careers&&r.city===s.city&&r.company===s.name))
 roles=roles.filter(r=>r.id.startsWith('curated-')).concat(pageJobs,jobs)
 const unique=new Map()
 for(const r of jobs)unique.set(r.board+'|'+r.city,{name:r.company,city:r.city,careers:r.board,sector:'Employer job board'})
 employers=[...unique.values()]
 refreshSkillOptions()
 lastFetched=Date.now()
}
const roleData=fetch('/assets/roles.json').then(r=>r.json()).catch(()=>[]).then(async rows=>{
 roles=rows.map((r,i)=>({...r,id:'curated-'+i}))
 await Promise.all([updateRoles(),skillTerms])
})
function experienceLabel([min,max]){
 return (max===null?min+'+':min+'–'+max)+' years'
}
function employerMark(r){
 if(!sampleRole(r))return indexedIcon(r.company,monogram(r.company))
 const org=directory.find(s=>s.name===r.company&&s.city===r.city)
 const mark=monogram(r.company)
 return org?companyIcon(org,mark):mark
}
function roleCard(r){
 const card=node('article',null,'opportunity job-tile')
 const identity=node('div',null,'job-id'),label=node('div')
 label.append(node('strong',r.company),node('small',[r.city,r.mode].filter(Boolean).join(' · ')))
 identity.append(employerMark(r),label)
 const link=node('a','View opening ↗')
 link.href=r.url;link.target='_blank';link.rel='noopener noreferrer'
 link.setAttribute('aria-label','View opening for '+r.role+' at '+r.company+' on the employer site')
 const tags=node('div',null,'job-tags')
 if(r.years)tags.append(node('span',experienceLabel(r.years)))
 for(const skill of r.skills.slice(0,3))tags.append(node('span',skill))
 card.append(identity,node('h2',r.role))
 if(tags.childElementCount)card.append(tags)
 const extra=node('details',null,'job-details')
 const summary=node('summary',r.skills.length>3?'Details (+'+(r.skills.length-3)+' skills)':'Details')
 summary.setAttribute('aria-description',r.role+' at '+r.company)
 const facts=node('dl')
 const date=r.deadline?new Date(r.deadline):null
 for(const [key,value] of [
  ['Company',r.company],['Role',r.role],['Sector',r.sector],['City',r.city],['Work mode',r.mode||'Not listed'],
  ['Experience',r.years?experienceLabel(r.years):'Not listed'],['Skills',r.skills.join(', ')||'Not listed'],
  ['Deadline',date&&Number.isFinite(+date)?date.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Not listed'],
  ['Source',r.source||new URL(r.url).hostname],['Listing',roleStatus(r)],['Job ID',sampleRole(r)?null:r.id]
 ])if(value)facts.append(node('dt',key),node('dd',value))
 extra.append(summary,facts)
 if(r.mode==='Remote')extra.append(node('small','Check location requirements for remote work.'))
 if(typeof r.board==='string'&&r.board.startsWith('https://')){
  const boardLink=node('a','All jobs at '+r.company+' ↗')
  boardLink.href=r.board;boardLink.target='_blank';boardLink.rel='noopener noreferrer'
  extra.append(boardLink)
 }
 const footer=node('footer',null,'job-foot')
 footer.append(link)
 const detail=[r.company,r.city,roleStatus(r)].join(' · ')
 card.append(extra,footer,bookmark({kind:'job',title:r.role,detail,city:r.city,url:r.url}))
 summary.append(' ',node('span',sampleRole(r)?'Sample · Unverified':roleStatus(r),'job-source'))
 return card
}
function displayRoles(rows,summary){
 rows=[...rows].sort(indexedFirst)
 const root=$('roles')
 root.replaceChildren()
 let shown=0
 const more=button('Show more roles',()=>{
  more.remove()
  root.append(...rows.slice(shown,shown+6).map(roleCard))
  shown+=6
  if(shown<rows.length)root.append(more)
 })
 more.click()
 $('role-heading').textContent=indexedSummary(rows)
 $('role-evidence').textContent=summary+' '+(rows.length?'Confirm availability before applying.':'Try a different city or skill. Missing information is not treated as a match.')+feedWarning
 $('role-results').hidden=false
}
function hideRoles(){scouting=false;$('role-results').hidden=true;$('roles').replaceChildren()}
$('clear-roles').onclick=()=>{hideRoles();$('city-query').focus()}
$('try-scout').onclick=()=>{
 $('planner').value='scout';$('planner').onchange()
 $('city-query').value='Find entry-level Python jobs in '+(searchedCity&&searchedCity!=='Online'?searchedCity:'Vijayawada and Vizag')
 $('city-query').select()
}
function careerLink(s){
 const link=node('a',s.name+' '+linkLabel(s)+' ↗','directory-link')
 link.href=s.careers;link.target='_blank';link.rel='noopener noreferrer'
 return link
}
let selectedCompany,profileFetched
function companyRoles(s){
 return s.directoryOnly?[]:publicJobs().companyJobs(s)
}
function companyActions(s,withMark=false){
 const row=node('div',null,'company-actions')
 const show=button('Details',()=>showCompany(s))
 show.setAttribute('aria-label','Details for '+s.name+' in '+s.city)
 if(withMark){
  const roles=findEmployer(s).jobs.filter(r=>!sampleRole(r))
  const label=node('div',null,'company-identity')
  label.append(careerLink(s),line(roles.length?roles.length+' indexed '+(roles.length===1?'role':'roles'):s.directoryOnly?'Directory lead':'Check career page'))
  row.append(companyMark(s),label,show)
  return row
 }
 row.append(careerLink(s),show)
 return row
}
$('company-profile').onclose=()=>{selectedCompany=null;$('company-info').replaceChildren()}
const companyPoint=s=>s.district?.point||s.lead?.point
function companyInArea(s){
 if(!area)return true
 const point=companyPoint(s)
 if(!point)return inArea(s.city)
 return area.radius?km(area.place,point)<=area.radius:withinViewport(point,area)
}
function showCompanyGroup(rows,title,zoom,placementNote){
 const dialog=$('company-group'),search=$('company-group-query'),root=$('company-group-rows')
 $('company-group-name').textContent=title
 $('company-group-note').textContent=placementNote||(rows.some(companyPoint)?
  'Pins show approximate areas. Check the office address with the company.':
  'These companies have a city listing without a usable area pin.')
 $('closer-zoom').hidden=!zoom
 $('closer-zoom').onclick=()=>{dialog.close();zoom?.()}
 search.value=''
 const sorted=[...rows].sort((a,b)=>a.name.localeCompare(b.name)).map(s=>({
  company:s,office:officeFor({city:s.city,label:s.name})
 }))
 search.oninput=()=>{
  const term=search.value.trim().toLowerCase()
  const matches=sorted.filter(({company:s,office})=>[s.name,office?.area,office?.building,office?.precision,
   s.district?.area,s.lead?.area,s.city,s.sector].join(' ').toLowerCase().includes(term))
  $('company-group-count').textContent=matches.length+' of '+rows.length+(rows.length===1?' company':' companies')
  root.scrollTop=0
  paged(root,matches,({company:s,office})=>{
   const row=button('',()=>showCompany(s))
   const area=office?.area||s.district?.area||s.lead?.area||s.city
   row.append(companyMark(s),node('strong',s.name),line([area,office?.precision,s.sector?.replace(/,\s*/g,', ')].filter(Boolean).join(' · ')))
   return row
  },24)
 }
 search.oninput()
 dialog.showModal()
}
function showCompany(s){
 const dialog=$('company-profile'),info=$('company-info')
 selectedCompany=s
 profileFetched=lastFetched
 const jobs=companyRoles(s)
 const source=s.directoryOnly?'Directory lead · Unverified':s.reviewed?'Community submission · Reviewed '+checkedDate({checked:s.reviewed}):
  s.checked?'Career page checked '+checkedDate(s):
  s.sector==='Employer job board'?'Employer job board':'Curated career link'
 $('company-name').textContent=s.name
 info.replaceChildren(line([s.city,s.sector,s.work_mode].filter(Boolean).join(' · ')),para(source))
 const actions=node('div',null,'profile-actions')
 actions.append(button('Explore referrals',()=>referralsFor(s.name,s.city)))
 const office=officeFor({city:s.city,label:s.name})
 if(office){
  const mapLink=node('a','View on opportunity map')
  mapLink.href=officeRoute(office)
  actions.append(mapLink)
 }
 info.append(actions)
 if(office){
  const details=node('div',null,'district-info')
  details.append(node('b',office.building+' · '+office.precision),line(office.area),
   line('Hyderabad job listings may use a different worksite.'))
  if(office.checked)details.append(line('Sources checked '+office.checked))
  for(const [label,url] of [[(office.sourceLabel||'Employer address')+' ↗',office.source],['Map pin ↗',office.pin]]){
   const a=node('a',label)
   a.href=url;a.target='_blank';a.rel='noopener noreferrer';details.append(a)
  }
  info.append(details)
 }
 if(s.summary)info.append(para(s.summary))
 if(!office&&s.district){
  const d=s.district
  const details=node('div',null,'district-info')
  details.append(node('b',d.area+' · Neighbourhood only'))
  for(const [label,url] of [['Employer address ↗',d.source],['Area coordinates ↗',d.geo]]){
   const a=node('a',label)
   a.href=url;a.target='_blank';a.rel='noopener noreferrer';details.append(a)
  }
  if(screen==='discover'&&searchedCity===s.city&&!$('streets').disabled){
   details.append(line('OpenFreeMap receives your IP and viewed area. The marker shows the neighbourhood, not an office entrance.'),
    button('Explore '+d.area,()=>{
     dialog.close()
     $('company-group').close()
     $('atlas').scrollIntoView({block:'center'})
     if(!$('layer-company').checked){
      $('layer-company').checked=true
      showOpenings()
     }
     exploreDistrict(s)
    },true))
  }
  info.append(details)
 }else if(!office&&s.lead?.point){
  const details=node('div',null,'district-info')
  details.append(node('b',(s.lead.area||s.city)+' · Approximate area'),line('Directory coordinates. Confirm the office address with the company.'))
  if(screen==='discover'&&searchedCity===s.city&&$('streets').checked){
   details.append(button('Zoom to area',()=>{
    dialog.close()
    $('company-group').close()
    $('atlas').scrollIntoView({block:'center'})
    exploreDistrict(s)
   }))
  }
  info.append(details)
 }
 if(s.website){
  const site=node('a','Company website · '+new URL(s.website).hostname+' ↗')
  site.href=s.website;site.target='_blank';site.rel='noopener noreferrer'
  info.append(site)
 }
 info.append(
  node('b',new URL(s.careers).hostname),careerLink(s),
  line('Confirm the office location and availability with the employer.'),
  node('h3',jobs.length?roleTotal(jobs.filter(r=>!sampleRole(r)).length,jobs.filter(sampleRole).length):'No roles indexed'))
 if(!jobs.length)info.append(para(s.directoryOnly?'No employer-confirmed vacancy in the index.':'Check the career page for current openings.'))
 else info.append(...jobs.map(roleCard))
 showEvidence(info,s)
 if(Object.hasOwn(coordinates,s.city)){
  const jump=mapCityButton(s.city)
  jump.addEventListener('click',()=>{dialog.close();$('company-group').close()},{capture:true})
  actions.append(jump)
 }
 if(!dialog.open)dialog.showModal()
}
let employerMatcher
function findEmployer(s,{employer='',skill,hiringOnly,careerPages=false}=agentScope()){
 if(careerPages&&s.directoryOnly&&!s.lead.career)return {s,jobs:[],ok:false}
 if(s.directoryOnly&&(!employer||hiringOnly))return {s,jobs:[],ok:!hiringOnly}
 const base=[s.name,s.city,s.sector,s.district?.area,...leadTerms(s)]
 if(employerMatcher?.text!==employer||employerMatcher?.terms!==directoryTerms){
  employerMatcher={text:employer,terms:directoryTerms,test:directoryMatcher(employer,directoryTerms)}
 }
 const fits=employerMatcher.test
 const jobs=companyRoles(s).filter(r=>(!hiringOnly||!sampleRole(r))&&roleFitsSkill(r,skill)&&fits([...base,r.role,r.mode],r.skills))
 return {s,jobs,ok:jobs.length>0||(!hiringOnly&&fits(base))}
}
function browseKind(){return $('browse-kind').value}
function browseCategory(){return categories.includes(browseKind())?browseKind():''}
$('browse-kind').onchange=()=>{
 const kind=browseKind()
 $('finder').hidden=$('hiring-now').hidden=!!kind
 $('career-pages').hidden=!!kind
 $('career-pages').ariaPressed='false'
 $('finder').value=''
 $('hiring-now').ariaPressed='false'
 $('browse-roles').textContent=kind==='projects'?'View projects':kind?'View events':'View jobs'
 eventType=''
 cityFilter=''
 applyFinder()
}
function filtering(){return !!$('finder').value.trim()||$('hiring-now').ariaPressed==='true'||$('career-pages').ariaPressed==='true'}
const narrowFinder=matchMedia('(max-width:365px), (min-width:761px) and (max-width:1100px)')
function updateFinderHint(){
 $('finder').placeholder=narrowFinder.matches?'Search companies or roles':'Search by company, role, skill or city'
}
narrowFinder.addEventListener('change',updateFinderHint)
updateFinderHint()
let gridItems=[]
function viewCards(grid){
 $('map-work').classList.toggle('cards',grid)
 $('company-grid').hidden=!grid
 if(grid)browseKind()?renderOpportunities():renderDirectory(gridItems)
 $('pins-view').ariaPressed=String(!grid)
 $('cards-view').ariaPressed=String(grid)
 if(!grid)window.dispatchEvent(new Event('resize'))
}
let outsideMap=[]
function expandMap(on){
 if($('map-work').classList.contains('wide')===on)return
 $('map-work').classList.toggle('wide',on)
 const anchor=on?$('browse-tools'):$('page-description')
 anchor.after($('browse-meta'))
 $('wide-view').ariaPressed=String(on)
 $('wide-view').querySelector('span').textContent=on?'Exit':'Expand'
 $('wide-view').title=on?'Exit expanded view':'Expand'
 $('wide-view').setAttribute('aria-label',$('wide-view').title)
 if(on){
  outsideMap=[...document.querySelectorAll('#skip-main,body>header,main>.lab-ribbon,.topline,#filter-panel,#discover>:not(#map-work,dialog)')].filter(el=>!el.inert)
  for(const el of outsideMap)el.inert=true
 }else{
  for(const el of outsideMap)el.inert=false
  outsideMap=[]
 }
 $('wide-view').focus({preventScroll:true})
 window.dispatchEvent(new Event('resize'))
}
$('wide-view').onclick=()=>expandMap(!$('map-work').classList.contains('wide'))
window.addEventListener('keydown',e=>{
 if(!e.defaultPrevented&&e.key==='Escape'&&!document.querySelector('dialog[open]')&&$('map-work').classList.contains('wide'))expandMap(false)
})
window.addEventListener('hashchange',()=>expandMap(false))
$('browse-roles').onclick=()=>{
 if(finderTimer)applyFinder()
 else scanAgents()
 openAgent(browseKind()==='projects'?2:browseKind()?1:0)
}
$('pins-view').onclick=()=>viewCards(false)
$('cards-view').onclick=()=>viewCards(true)
function applyFinder(){
 clearTimeout(finderTimer)
 finderTimer=null
 $('company-grid').inert=false
 if(!$('india-panel').hidden)toggleIndia(false)
 if(searchedCity)clearCity()
 scoutMode('matches')
 showOpenings()
}
let finderTimer
$('finder').oninput=()=>{
 clearTimeout(finderTimer)
 $('company-grid').inert=true
 finderTimer=setTimeout(applyFinder,160)
}
$('finder').onkeydown=event=>{
 if(event.key!=='Enter'||event.isComposing||discoverLoading||!$('finder').value.trim())return
 event.preventDefault()
 if(finderTimer)applyFinder()
 if(gridItems.length===1)showCompany(gridItems[0].s)
 else if(gridItems.length)showGrid()
}
function showGrid(){
 viewCards(true)
 $('cards-view').focus()
 $('map-work').scrollIntoView({block:'nearest'})
}
$('hiring-now').onclick=()=>{
 $('hiring-now').ariaPressed=String($('hiring-now').ariaPressed!=='true')
 applyFinder()
}
$('career-pages').onclick=()=>{
 $('career-pages').ariaPressed=String($('career-pages').ariaPressed!=='true')
 applyFinder()
}
$('finder-reset').onclick=()=>{
 $('career-pages').ariaPressed='false'
 if(browseKind()||area||searchedCity||cityFilter)clearCity()
 if(browseKind()){$('browse-kind').focus();return}
 $('finder').value=''
 $('hiring-now').ariaPressed='false'
 applyFinder()
 $('finder').focus()
}
function renderOpportunities(){
 const projects=browseKind()==='projects'
 const rows=agentLists[projects?2:1]
 const online=rows.filter(r=>r.city==='Online').length
 const unmapped=projects?rows.filter(r=>!r.hub||!coordinates[r.hub]).length:rows.filter(r=>r.city!=='Online'&&!coordinates[r.city]).length
 const label=projects?'project':(browseCategory()||'event').toLowerCase()
 $('finder-count').textContent=[rows.length+' '+label+(rows.length===1?'':'s'),online&&online+' online',unmapped&&unmapped+' without a pin',searchedCity||cityFilter].filter(Boolean).join(' · ')
 $('finder-reset').hidden=!(searchedCity||cityFilter)
 $('finder-reset').textContent='All cities'
 if($('company-grid').hidden)return
 const cards=rows.map(r=>{
  const city=projects?r.hub:r.city
  const card=projects?projectCard(r,{close:()=>expandMap(false)}):eventCard(r)
  if(city&&coordinates[city]&&city!=='Online')card.append(button('Show on map',()=>{
   viewCards(false)
   $('city-query').value=city
   $('city-form').requestSubmit()
   $('map-work').scrollIntoView({block:'start'})
  }))
  return card
 })
 $('company-grid').replaceChildren(...(cards.length?cards:[para('No matching '+label+'s. Try another city or adjust your filters.')]))
}
function directorySummary(root,total,indexed,samples){
 const separator=()=>node('span',' · ','count-gap')
 root.replaceChildren(node('strong',total.toLocaleString('en-IN')),' ',total===1?'company':'companies',
  separator(),node('strong',indexed.toLocaleString('en-IN')),' ',indexed===1?'open job':'open jobs')
 if(samples&&$('layer-demo')?.checked)root.append(separator(),node('strong',samples.toLocaleString('en-IN')),samples===1?' sample role':' sample roles')
}
function rankCompanies(items){
 return items.map(({s,jobs})=>({s,jobs,roles:jobs.filter(r=>!sampleRole(r)).length}))
  .sort((a,b)=>b.roles-a.roles||byDistance(a.s,b.s)||a.s.name.localeCompare(b.s.name))
}
function renderDirectory(items){
 const matched=items.flatMap(x=>x.jobs),examples=matched.filter(sampleRole).length
 directorySummary($('finder-count'),items.length,matched.length-examples,examples)
 if(filtering())$('finder-count').append(node('span',' · Company results only','count-detail'))
 $('finder-reset').textContent=filtering()?'Clear search':area?'Clear area':'All cities'
 if(directoryNotice)$('finder-count').textContent=directoryNotice
 $('finder-reset').hidden=!(filtering()||area||searchedCity||cityFilter)
 gridItems=items
 if($('company-grid').hidden)return
 paged($('company-grid'),rankCompanies(items),({s,jobs,roles})=>{
  const card=node('article',null,'company-tile'),head=node('div',null,'employer-head')
  const label=node('div')
  label.append(node('h3',s.name),line(companyLocation(s)))
  head.append(companyMark(s),label)
  const actions=node('div',null,'buttons')
  actions.append(button('Details',()=>showCompany(s)),button(companyPoint(s)?'Show on map':'Show city',()=>{
   viewCards(false)
   if(!$('india-panel').hidden)toggleIndia(false)
   scoutMode('matches',true)
   closeSuggestions()
   closePoint()
   clearPair()
   setArea(null)
   ++action
   cityFilter=eventType=''
   compare=[]
   searchedCity=s.city
   $('city-query').value=s.city
   $('all-cities').hidden=false
   cityLinks()
   showOpenings()
   flyCity(s.city,coordinates[s.city])
   if(companyPoint(s)&&$('streets').checked)exploreDistrict(s)
   $('map-work').scrollIntoView({block:'start'})
  }))
  const first=jobs.find(r=>!sampleRole(r))||jobs[0]
  const status=roles?roleTotal(roles):jobs.length?'Sample role':s.directoryOnly?'Directory lead · Unverified':'No indexed roles'
  card.append(head,node('small',status,roles?'has-jobs':'listing-status'),para(first?first.role:s.sector||new URL(s.careers).hostname),actions,saveCompany(s))
  return card
 })
 if(!items.length)$('company-grid').append(para('No matching companies. Try a broader search or change the map filters.'))
}
function cityLinks(){
 paged($('companies'),directory.filter(s=>s.city===searchedCity&&findEmployer(s).ok),s=>companyActions(s,true),16)
 if(!scouting){
  const local=filtering()?directory.filter(s=>s.city===searchedCity).flatMap(s=>findEmployer(s).jobs):publicJobs().display.filter(r=>r.city===searchedCity&&roleFitsSkill(r,agentScope().skill))
  if(local.length)displayRoles(local,'Employer listings in '+searchedCity+'.')
  else hideRoles()
 }
}
async function loadDirectory(background=false){
 const n=++directoryVersion
 await roleData
 if(Date.now()-lastFetched>=60000)await updateRoles()
 let rows=[]
 try{
  const r=publicDemo?Response.json([]):await fetch('/api/startups',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)})
  if(r.ok)rows=(await r.json()).filter(s=>s.careers.startsWith('https://')&&!original.some(o=>o.careers===s.careers&&o.city===s.city))
 }catch{}
 if(n!==directoryVersion)return
 await registerPoints(rows)
 const leads=await startupCatalog(await cities)
 if(n!==directoryVersion)return
 directoryNotice=leads.length?'':'Partial directory · Refresh to retry'
 const next=combineCompanies(original.concat(pages,employers,rows.filter(r=>!pages.some(p=>p.city===r.city&&p.careers===r.careers))),leads)
 if(selectedCompany&&$('company-profile').open){
  const current=next.find(s=>['name','city','careers','reviewed'].every(k=>s[k]===selectedCompany[k]))
  if(!current)$('company-profile').close()
  else if(lastFetched!==profileFetched||JSON.stringify(current)!==JSON.stringify(selectedCompany))showCompany(current)
 }
 if(background===true&&next.length===directory.length&&next.every((row,i)=>row===directory[i]||JSON.stringify(row)===JSON.stringify(directory[i])))return
 directory=next
 if(background===true&&screen==='startups'&&data){
  const before=$('content').querySelector('select')?.value
  const term=$('hiring-search')?.value
  const scope=$('content').querySelector('[aria-label="Listing evidence"]')?.value
  draw()
  if(term)$('hiring-search').value=term
  if(scope)$('content').querySelector('[aria-label="Listing evidence"]').value=scope
  const filter=$('content').querySelector('select')
  if(before&&Array.from(filter.options).some(o=>o.value===before)){
   filter.value=before;filter.onchange()
  }else filter.onchange()
 }
 cityLinks()
 if(screen==='discover')showOpenings()
}
let action=0
function clearCity(){
 closeSuggestions()
 closePoint()
 setArea(null)
 hideRoles()
 ++action;searchedCity=cityFilter=''
 eventType='';compare=[]
 $('city-query').value=''
 $('companies').replaceChildren()
 $('all-cities').hidden=true
 $('city-reply').textContent='Search project hubs and company career pages.'
 flyCity(null);showOpenings()
}
$('all-cities').onclick=clearCity
$('fit').addEventListener('click',clearCity)
$('reset').addEventListener('click',clearCity)
$('planner').onchange=()=>{closeSuggestions();++action;$('ai-disclosure').hidden=$('planner').value==='plan'}
// Keep simple local city commands usable while the optional SDK service starts.
function browserCityPlan(q,catalog){
 const tokens=t=>' '+t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
 const text=tokens(q).replace(/\bbangalore\b/g,'bengaluru').replace(/\bvizag\b/g,'visakhapatnam')
 const category=categories.find(c=>text.includes(tokens(c))||text.includes(tokens(c+'s')))||''
 if(category&&/\b(online|remote|virtual)\b/.test(text))return {city:'Online',category}
 const names=Object.keys(catalog).filter(c=>!c.includes(' · ')&&text.includes(tokens(c)))
 if(names.length!==1)return {}
 return {city:names[0],category}
}
function mapSkills(query,terms){
 const keys=Object.keys(terms).sort((a,b)=>b.length-a.length)
 if(!keys.length)return []
 const pattern=keys.map(k=>k.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|')
 const regex=new RegExp('(?<![\\p{L}\\p{N}_])(?:'+pattern+')(?![\\p{L}\\p{N}_])','gu')
 const text=query.toLowerCase().replace(/\bgo\s+to\b/g,'')
 return [...new Set(Array.from(text.matchAll(regex),m=>terms[m[0]]))]
}
$('city-form').onsubmit=async event=>{
 event.preventDefault()
 closeSuggestions()
 const mode=event.submitter?$('planner').value:'plan'
 const id=++action,q=$('city-query').value.trim(),list=await cities
 if(!q)return
 const terms=await skillTerms
 if(id!==action)return
 const explicit=Object.hasOwn(list,q)?[]:mapSkills(q,terms)
 if(explicit.length>1){
  if(screen!=='discover')return
  openBrief(q)
  if(localReady)$('brief-form').requestSubmit($('brief-local'))
  else $('brief-status').textContent='Your map query is ready. Choose a search option when available.'
  return
 }
 setArea(null)
 closePoint()
 hideRoles();$('companies').replaceChildren();$('comparison').replaceChildren()
 searchedCity=cityFilter=eventType='';compare=[]
 $('city-reply').textContent='Finding the city…'
 let plan
 try{
  if(mode==='plan'&&Object.hasOwn(list,q))plan={city:q}
  else if(publicDemo||browserSearch)plan=browserCityPlan(q,list)
  else{
   const r=await fetch('http://127.0.0.1:8748/'+mode,{method:'POST',credentials:'omit',body:q,signal:AbortSignal.timeout(mode==='plan'?1700:28000)})
   if(mode==='plan'&&(r.status>=500||r.status===429))throw Error()
   plan=await r.json()
  }
 }catch{
  plan=mode==='plan'?browserCityPlan(q,list):{error:'AI unavailable. Try local search.'}
 }
 if(id!==action)return
 hideRoles()
 if(mode==='scout'&&Array.isArray(plan.matches)){
  await roleData
  if(id!==action)return
  const found=plan.matches.map(id=>roles.find(r=>r.id===id)).filter(r=>r&&inCountry(r.city))
  const summary=['Build4Real AI checked '+plan.checked+' listings',plan.locations.join(' and ')||'all cities',plan.skill||'any skill',plan.years<0?'any experience':plan.years+' years of experience'].join(' · ')+'.'
  scouting=true
  displayRoles(found,summary)
  const city=found[0]?.city||plan.locations.find(inCountry)
  eventType='';compare=[];cityFilter='';searchedCity=city||''
  if(city)flyCity(city,list[city]);else flyCity(null)
  $('all-cities').hidden=false
  cityLinks();showOpenings()
  $('city-reply').textContent='Build4Real AI found '+found.length+' of '+plan.checked+' listings matching your criteria.'
  $('role-heading').focus({preventScroll:true})
  $('role-results').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  return
 }
 if((plan.city&&!inCountry(plan.city))||plan.locations?.some(c=>!inCountry(c)||(!(c in list)&&c!=='Online'))){
  clearCity()
  $('city-reply').textContent='This location is outside your filter. Choose another country or Worldwide.'
  return
 }
 if(!Object.hasOwn(list,plan.city)&&plan.city!=='Online'){
  clearCity()
  $('city-query').value=q
  $('city-reply').textContent=mode==='plan'?'Choose one city from the list and try again.':plan.error||'Try a supported city.'
  if(mode==='plan'&&q.length>=2&&q.length<=90)showSuggestions(q,true)
  return
 }
 searchedCity=plan.city;cityFilter=''
 eventType=categories.includes(plan.category)?plan.category:''
 compare=plan.locations?.length===2&&new Set(plan.locations).size===2?plan.locations:[]
 if(Number.isInteger(plan.minutes)&&plan.minutes>0&&plan.minutes<=10080){
  const time=$('time')
  if(!Array.from(time.options).some(o=>Number(o.value)===plan.minutes))time.add(new Option(plan.minutes+' minutes',String(plan.minutes)))
  time.value=String(plan.minutes)
  time.dispatchEvent(new Event('change'))
 }
 const skill=$('skill')
 const requested=explicit[0]||plan.skill
 if(requested&&Object.values(terms).includes(requested)){
  if(!Array.from(skill.options).some(o=>o.value===requested))skill.add(new Option(requested,requested))
  skill.value=requested
 }
 skill.dispatchEvent(new Event('change'))
 $('all-cities').hidden=false
 if(compare.length===2&&compare.every(c=>coordinates[c]))showPair()
 else flyCity(searchedCity==='Online'?null:searchedCity,list[searchedCity])
 cityLinks()
 showOpenings()
 if(requested&&skill.value===requested&&eventType==='Job'){
  const count=agentLists[0].length
  $('city-reply').textContent=searchedCity+' · '+count+' '+requested+(count===1?' role':' roles')+' in the index'
 }
}
function roleFitsSkill(r,skill){
 return !skill||r.skills.some(s=>s.toLowerCase()===skill)
}
function updateReferralSearch(){
 const box=$('city-referrals')
 box.replaceChildren()
 const city=searchedCity
 if(publicDemo)return
 if(!city||city==='Online'||!inCountry(city)||!inArea(city)||!roles.some(r=>r.city===city&&r.skills.length&&!r.cached))return
 const skill=agentScope().skill
 const check=button('Check referrals in '+city,async()=>{
  const dialog=$('referral-results'),body=$('referral-body')
  const jump=view=>{dialog.close();deskView=view;location.hash='workspace'}
  $('referral-heading').textContent=city+' referrals'
  body.replaceChildren(para('Checking referral offers…'))
  dialog.showModal()
  dialog.onclose=()=>body.replaceChildren()
  try{
   const response=await fetch('/api/referrals/city?'+new URLSearchParams({city,skill}),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)})
   if(!response.ok)throw Error()
   const {configured,paused,disabled,results:hits,matched,total}=await response.json()
   if(!dialog.open||searchedCity!==city||agentScope().skill!==skill){dialog.close();return}
   body.replaceChildren(para('Local demo · Employer affiliations are unverified. No project details are shared by this check.'))
   if(paused||disabled){
    body.append(para(paused?'Your referral search is paused. Resume matching in Workspace to check this city.':'Referral checks are off. Enable them in Workspace under Access to check this city.'),button('Open Workspace',()=>jump('Matches'),true))
    return
   }
   if(!configured){
    body.append(para('Set up a personal agent in Workspace to match your experience and interests.'),button('Open Workspace',()=>jump('Matches'),true))
    return
   }
   body.append(node('h3',matched+' new '+(matched===1?'match':'matches')+' across '+total+(total===1?' offer':' offers')+(skill?' · '+skill:'')))
   if(matched>hits.length)body.append(line('Showing the first '+hits.length+' results. Open Workspace to review all matches.'))
   for(const o of hits){
    const card=node('article')
    card.append(node('h3',o.job),para(o.skill+' · Minimum '+refYears(o.minimum)+' · Experience requirement met'),line(o.source?'Indexed employer listing':'Sample role'))
    body.append(card)
   }
   if(!hits.length)body.append(para('Results exclude your own offers and existing requests. Matches require your keyword, skill and minimum experience.'))
   body.append(button('View all matches',()=>jump('Matches'),true),button('Open inbox',()=>jump('Inbox')))
  }catch{if(dialog.open)body.replaceChildren(para('Cannot load referral offers. Close and try again.'))}
 })
 box.append(check)
}
// The map, the three agents and the shortlist share the same scope.
function scoutMode(mode,reveal=false){
 const panel=$('scout-panel')
 panel.dataset.mode=mode
 for(const name of ['matches','location','compare']){
  $('scout-'+name).setAttribute('aria-pressed',String(name===mode))
 }
 $('scout-overview').hidden=mode!=='matches'
 $('city-desk').hidden=mode==='matches'
 $('location-options').hidden=mode!=='location'
 $('compare-picker').hidden=mode!=='compare'
 $('compare-picker').open=mode==='compare'
 $('comparison').hidden=mode!=='compare'
 panel.scrollTop=0
 if(reveal&&compactMap.matches){
  const target=mode==='matches'&&innerHeight>610?document.querySelector('.explorer .geo'):panel
  target.scrollIntoView({block:'start'})
 }
}
for(const mode of ['matches','location','compare']){
 $('scout-'+mode).onclick=()=>scoutMode(mode)
}
$('scout-prompt').onsubmit=e=>{
 e.preventDefault()
 const query=$('scout-request').value.trim()
 if(!query)return
 if(finderTimer)applyFinder()
 openBrief(query)
 if(localReady)$('brief-form').requestSubmit($('brief-local'))
 else $('brief-status').textContent='Local search is starting. Your request is ready to run.'
}
$('scout-refresh').onclick=async()=>{
 const refresh=$('scout-refresh')
 refresh.disabled=true
 try{await $('run-agents').onclick()}
 finally{refresh.disabled=false}
}
function exploreHub(city){
 previewHub()
 if(!$('india-panel').hidden)toggleIndia(false)
 scoutMode('matches',true)
 $('city-query').value=city
 $('city-form').requestSubmit()
}
function scoutRadius(point,radius){
 closeSuggestions()
 closePoint()
 clearPair()
 ++action
 ++indiaRequest
 selectedPlace=null
 searchedCity=cityFilter=eventType=''
 compare=[]
 hideRoles()
 $('companies').replaceChildren()
 $('places').replaceChildren()
 $('nearby').replaceChildren()
 $('global-nearby').replaceChildren()
 $('all-cities').hidden=true
 const place={name:'Selected point',lat:point.lat,lon:point.lon,pin:true}
 setArea({place,radius,center:{lat:place.lat,lng:place.lon}})
 markPoint(place)
 drawRange(place,radius)
 showOpenings()
 scoutMode('matches',true)
}
$('scope-clear').onclick=()=>{
 if(!browserSearch&&!publicDemo&&country==='IN')toggleIndia(true)
 else clearCity()
 $('scout-matches').focus({preventScroll:true})
}
function renderScout(visible,counts){
 const city=searchedCity||cityFilter
 const active=!!(area||city)
 $('scout-scope').hidden=!active
 const radius=area?.radius
 $('scope-name').textContent=area?.place?.name||city||'Current map area'
 const photo=cityPhoto(city)
 if(photo)$('scope-name').prepend(photo)
 const distances=$('scope-distance')
 distances.hidden=!radius
 if(radius){
  const steps=[...new Set([5,10,25,50,100,radius])].sort((a,b)=>a-b)
  distances.replaceChildren(...steps.map(value=>{
   const b=button(value+' km',()=>{
    const p=area.place
    if(p.pin)scoutRadius(p,value)
    else if(p.key){$('global-km').value=value;$('global-range').requestSubmit()}
    else{$('radius').value=value;choosePlace(p)}
    distances.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
   })
   b.setAttribute('aria-pressed',String(value===radius))
   return b
  }))
 }
 const companies=browseKind()||(!filtering()&&!$('layer-company').checked)?[]:
  visible.filter(x=>!city||x.s.city===city)
 const picks=$('scout-picks')
 picks.replaceChildren()
 picks.hidden=!(active||filtering())||!companies.length
 const n=companies.length
 const breakdown=$('pin-breakdown')
 breakdown.replaceChildren()
 breakdown.hidden=!active||!n
 if(!breakdown.hidden){
  const mapped=[],other=[],officePins=[]
  for(const {s} of companies){
   if(officeFor({city:s.city,label:s.name}))officePins.push(s)
   else if(companyPoint(s))mapped.push(s)
   else other.push(s)
  }
  if(officePins.length)breakdown.append(button(officePins.length+' curated office '+(officePins.length===1?'pin':'pins'),()=>{
   const precisionCounts=new Map()
   for(const s of officePins){
    const kind=officeFor({city:s.city,label:s.name}).precision.toLowerCase()
    precisionCounts.set(kind,(precisionCounts.get(kind)||0)+1)
   }
   const coverage=[...precisionCounts].sort().map(([kind,count])=>count+' '+kind+(count===1?'':'s')).join(' · ')
   showCompanyGroup(officePins,'Hyderabad office pins',undefined,coverage+'. Job listings cover Hyderabad.')
  }))
  if(mapped.length)breakdown.append(button(mapped.length+' mapped by area',()=>showCompanyGroup(mapped,(city||'Selection')+' · Area pins')))
  if(other.length)breakdown.append(button(other.length+' city only',()=>showCompanyGroup(other,(city||'Selection')+' · City only')))
 }
 $('scope-note').textContent=(!counts.size&&!n?'No mapped matches. Try a wider area.':
  n?n.toLocaleString('en-IN')+(n===1?' company.':' companies.'):'Showing selected listings.')+
  (radius?' Approximate areas or city centres.':'')
 if(directoryNotice&&!browseKind())$('scope-note').textContent=directoryNotice
 if(!picks.hidden){
  const ranked=rankCompanies(companies)
  picks.append(node('h3',active?'Companies in this area':'Matching companies'))
  for(const {s,roles} of ranked.slice(0,4)){
   const row=button('',()=>showCompany(s))
   row.setAttribute('aria-haspopup','dialog')
   const label=node('strong',s.name)
   if(!city)label.append(line(s.city))
   row.append(companyMark(s),label)
   if(roles)row.append(line(roles+(roles===1?' job':' jobs')))
   picks.append(row)
  }
  if(n>4)picks.append(button('See all '+n.toLocaleString('en-IN')+' companies',showGrid))
 }
 renderMapMessage(counts,companies.length,active)
}
function renderMapMessage(counts,companyCount,active){
 const host=$('map-message'),kind=browseKind()
 const show=(heading,copy,label,run)=>{
  host.replaceChildren(node('h3',heading),para(copy),button(label,run,true))
  host.hidden=false
 }
 host.hidden=true
 if($('atlas').hidden){
  show('Interactive map unavailable','You can still browse the listings and explore cities with Map scout.','Browse grid',showGrid)
 }else if(!counts.size&&!active&&($('layer-demo').disabled||!$('layer-demo').checked)){
  if(kind){
   const rows=agentLists[kind==='projects'?2:1]
   const label=kind==='projects'?'projects':'events'
   if(rows.length)show('No map pins for these '+label,'The grid includes online listings and places without coordinates.','Browse '+label,showGrid)
   else show('No matching '+label,'Try another listing type or change the location.','Show all listings',()=>{
    $('browse-kind').value='';$('browse-kind').onchange();$('browse-kind').focus()
   })
  }else if(filtering()&&!companyCount){
   show('No matching companies','Try another city, company name or skill.','Clear search',()=>$('finder-reset').click())
  }else if($('filter-button').classList.contains('filtered')){
   show('No locations in these layers','Change the filters to see more places.','Edit filters',()=>$('scan-filter').click())
  }else if(country&&directory.length){
   show('No locations in the directory here','Pick a point on the map or explore all locations.','Search worldwide',()=>{
    $('country').value='';changeCountry();$('country').focus()
   })
   host.append(button('Use map',()=>{
    host.hidden=true
    $('atlas').querySelector('canvas')?.focus({preventScroll:true})
   }))
  }
 }
}
$('atlas').addEventListener('atlasready',()=>{if($('atlas').hidden)showOpenings()})
$('city-order').onchange=()=>showOpenings()
function cityRanking(counts,roleCounts,samples,showRoles){
 const list=$('suggested'),sort=$('city-order')
 $('city-sort').hidden=!counts.size
 $('city-total').textContent=counts.size
 sort.options[0].disabled=!showRoles
 if(!showRoles&&sort.value==='roles')sort.value='listings'
 const byRoles=sort.value==='roles',alphabetical=sort.value==='name',directoryMode=!browseKind()
 const unitOne=directoryMode?'company':'listing',unitMany=directoryMode?'companies':'listings'
 const jobOne=directoryMode?'open job':'role',jobMany=directoryMode?'open jobs':'roles'
 const cities=Array.from(counts,([city,total])=>{
  const jobs=showRoles?roleCounts.get(city)||0:0
  const examples=showRoles?samples.get(city)||0:0
  return {city,total,jobs,examples,score:byRoles?jobs:total}
 })
 cities.sort((a,b)=>(alphabetical?0:b.score-a.score||b.total-a.total)||a.city.localeCompare(b.city))
 const insight=$('city-insight')
 insight.hidden=!!(area||searchedCity||cityFilter||!byRoles||!cities[1]?.jobs)
 if(!insight.hidden){
  const [first,second]=cities
  const total=first.jobs+second.jobs
  const pair=[first.city,second.city]
  insight.textContent='Compare '+pair.join(' and ')
  insight.title=total.toLocaleString('en-IN')+' indexed roles across both cities'
  insight.setAttribute('aria-description',insight.title)
  insight.onclick=()=>{
   scoutMode('compare')
   compareLocations(pair)
   $('comparison').querySelector('button')?.focus({preventScroll:true})
  }
 }
 const highest=cities.reduce((max,r)=>Math.max(max,r.score),1)
 previewHub()
 list.replaceChildren(...cities.map(({city,total,jobs,examples,score})=>{
  const row=button('',()=>exploreHub(city))
  row.className='city-result'
  row.dataset.city=city
  const name=node('span',city,'city-name')
  const value=byRoles?jobs.toLocaleString('en-IN')+' '+(jobs===1?jobOne:jobMany):total.toLocaleString('en-IN')+' '+(total===1?unitOne:unitMany)
  const summary=directoryMode
   ? city+' · '+total.toLocaleString('en-IN')+' directory '+(total===1?unitOne:unitMany)+(showRoles?' · '+jobs.toLocaleString('en-IN')+' indexed '+(jobs===1?jobOne:jobMany):'')
   : city+' · '+total+(total===1?' map listing':' map listings')+(showRoles?' · '+roleTotal(jobs,examples):'')
  row.title=summary
  row.setAttribute('aria-description',byRoles?total.toLocaleString('en-IN')+' '+(total===1?unitOne:unitMany)+(examples&&$('layer-demo')?.checked?' including '+examples+' sample roles':''):showRoles?roleTotal(jobs,examples):'Select to explore this city')
  const meter=node('meter')
  meter.setAttribute('aria-hidden','true')
  meter.min=0;meter.max=highest;meter.value=score
  const photo=cityPhoto(city)
  if(photo)row.append(photo)
  row.append(name,meter,line(value))
  if(byRoles)name.append(line(total.toLocaleString('en-IN')+' '+(total===1?unitOne:unitMany)))
  if(city===(searchedCity||cityFilter))row.setAttribute('aria-current','location')
  row.onpointerenter=()=>previewHub(city)
  row.onpointerleave=()=>previewHub()
  row.onfocus=()=>previewHub(city)
  row.onblur=()=>previewHub()
  return row
 }))
 list.scrollTop=0
}
let discoverLoading=true,discoverVisit=0
function showOpenings(){
 if(discoverLoading&&screen==='discover')return
 updateReferralSearch()
 $('global-range').hidden=!(area?.place?.key||searchedCity&&coordinates[searchedCity])
 $('global-range').querySelector('button').textContent=area?.place?.key?'Update radius':'Find nearby'
 scanAgents()
 if(selectedPlace)nearby(selectedPlace)
 previewEvents()
 const skill=$('skill'),limit=Number($('time').value)
 const matches=openings.filter(p=>inCountry(p.hub)&&p.minutes<=limit&&(!skill.selectedIndex||p.skill.toLowerCase()===skill.value.toLowerCase()))
 const suggestions=$('suggested')
 const counts=new Map()
 const roleCounts=new Map(),sampleCounts=new Map(),selectedSkill=agentScope().skill
 const focused=filtering()
 const scope=agentScope()
 const employers=directory.filter(s=>inCountry(s.city)).map(s=>findEmployer(s,scope)).filter(x=>x.ok)
 const visible=employers.filter(x=>companyInArea(x.s))
 const kind=browseKind()
 if(kind)renderOpportunities()
 else renderDirectory(searchedCity?visible.filter(x=>x.s.city===searchedCity):visible)
 const selectedCity=searchedCity||cityFilter
 const pins=!kind&&(focused||$('layer-company').checked)?visible
  .filter(({s})=>companyPoint(s)&&(!selectedCity||s.city===selectedCity))
  .map(({s,jobs})=>({...s,mapPoint:companyPoint(s),matches:jobs.length})):[]
 syncDistricts(pins,showCompany,showCompanyGroup)
 const matchingRoles=focused?[...new Set(visible.flatMap(x=>x.jobs))]:publicJobs().display.filter(r=>inCountry(r.city)&&inArea(r.city)&&roleFitsSkill(r,selectedSkill))
 for(const r of matchingRoles){
  const totals=sampleRole(r)?sampleCounts:roleCounts
  totals.set(r.city,(totals.get(r.city)||0)+1)
 }
 const hiring=focused||$('layer-roles').checked
 const listings=kind?(kind==='projects'?matches.filter(p=>inArea(p.hub)):
  activeEvents().filter(e=>e.city!=='Online'&&inArea(e.city)&&(!browseCategory()||browseCategory()===e.category)).map(e=>({hub:e.city,kind:'event'}))):[
  ...(hiring?matchingRoles.map(r=>({hub:r.city,kind:sampleRole(r)?'sample':'role'})):[]),
  ...(!focused&&$('layer-project').checked?matches:[]),
  ...(focused||$('layer-company').checked?visible.map(({s})=>({hub:s.city,kind:'company'})):[]),
  ...(!focused&&$('layer-event').checked?activeEvents().filter(e=>!eventType||e.category===eventType).map(e=>({hub:e.city,kind:'event'})):[])
 ]
 for(const {hub:c,kind:type} of listings)if(c&&c!=='Online'&&(type==='company'||inArea(c)))counts.set(c,(counts.get(c)||0)+1)
 cityRanking(counts,roleCounts,sampleCounts,!kind&&(hiring||$('layer-company').checked))
 renderScout(visible,counts)
 if(!matches.some(p=>p.hub===cityFilter))cityFilter=''
 if(!counts.size&&kind)suggestions.append(line(kind!=='projects'&&agentLists[1].some(e=>e.city==='Online')?'Online only. Open Grid to browse events.':'No city pins for this selection.'))
 else if(!counts.size&&!area?.radius)suggestions.append(line('No city listings for these layers.'+(!area&&$('include-online').checked?' Online opportunities are below.':'')))
 syncCommunity(listings,city=>{
  if(kind||listings.some(r=>r.hub===city&&r.kind)){
   exploreHub(city)
   return
  }
  if(searchedCity)clearCity()
  cityFilter=city;showOpenings();$('clear-city')?.focus()
 })
 const rows=matches.filter(p=>inArea(p.hub)&&(!(cityFilter||searchedCity)||p.hub===(cityFilter||searchedCity)))
 if(area){
  const districts=pins.slice().sort((a,b)=>Number(!!b.district)-Number(!!a.district))
  paged($('companies'),districts,s=>{
   const row=node('div')
   row.append(line((s.district?.area||s.lead?.area||s.city)+' · Approximate neighbourhood'),companyActions(s))
   return row
  },16)
  $('city-reply').textContent=(area.place?.key?area.place.name+' · ':'')+counts.size+(counts.size===1?' city':' cities')+' with listings. Agents updated.'+(districts.length?' Nearby company areas · '+districts.length:'')
 }
 else if(!searchedCity&&!scouting&&!cityFilter)$('city-reply').textContent='Search project hubs and company career pages.'
 if(searchedCity&&!scouting){
  const companies=employers.filter(({s})=>s.city===searchedCity).length
  const events=activeEvents().filter(e=>e.city===searchedCity).length
  $('city-reply').textContent=[searchedCity,rows.length+(rows.length===1?' project':' projects'),companies+(companies===1?' company':' companies'),events+(events===1?' event':' events')].join(' · ')
 }
 if(eventType)$('city-reply').textContent=searchedCity+' · '+eventType+' · '+activeEvents().filter(e=>e.city===searchedCity&&e.category===eventType).length+' upcoming'
 if(searchedCity&&directoryNotice&&!browseKind())$('city-reply').textContent=searchedCity+' · '+directoryNotice
 $('opening-count').textContent=rows.length===1?'1 volunteer opening':rows.length+' volunteer openings'
 $('opening-status').textContent=rows.length?'':'Try another skill or a longer time window.'
 if(cityFilter){
  const clear=button(cityFilter+' ×',()=>{cityFilter='';showOpenings();$('reload-openings').focus()})
  clear.id='clear-city';clear.setAttribute('aria-label','Clear city filter')
  $('opening-status').append(clear)
 }
 $('opening-list').replaceChildren(...rows.map(p=>{
  const box=node('article')
  box.dataset.id=p.id
  const review=button('Review opening',()=>reviewOpening(p,review),true)
  box.append(line(p.skill+' · '+p.minutes+' min'+(p.hub?' · '+p.hub:'')),node('h2',p.name),para(p.brief),node('h3',p.task),para(p.done),line('Reviewer · '+p.owner),node('div',null,'buttons'))
  if(!publicDemo)box.lastChild.append(review)
  box.lastChild.append(openingLink(p))
  return box
 }))
}
async function reviewOpening(p,review){
   review.disabled=true
   try{
    const current=await request()
    if(screen!=='discover')return
    const match=current.projects.find(item=>item.id===p.id)
    if(!match||match.stage!=='open'||match.revision!==p.revision){
     await loadOpenings()
     $('opening-status').textContent='This opening has changed. Check the latest projects.'
     $('openings').hidden=false
     return
    }
    data=current
    if(match.mine||match.requests.length){location.hash='workspace';return}
    apply(match)
   }catch(e){$('opening-status').textContent=e.message}
   finally{review.disabled=false}
}
async function loadOpenings(background=false){
 const version=++feedVersion
 try{
  const result=publicDemo?Response.json(samples().projects):await fetch('/api/openings',{credentials:'omit',cache:'no-store'})
  if(!result.ok)throw Error()
  const rows=await result.json()
  if(version!==feedVersion||screen!=='discover')return
  await registerPoints(rows)
  if(version!==feedVersion||screen!=='discover')return
  if(background===true&&JSON.stringify(rows)===JSON.stringify(openings)&&$('openings').hidden===!rows.length)return
  openings=rows
  refreshSkillOptions()
  $('openings').hidden=!rows.length
  showOpenings()
 }catch{
  if(version!==feedVersion||screen!=='discover')return
  openings=[]
  scanAgents()
  syncCommunity([])
  $('openings').hidden=false
  $('opening-list').replaceChildren()
  $('opening-count').textContent='Volunteer openings'
  $('opening-status').textContent='Openings unavailable. Sample tasks are still available.'
 }
}
function refreshSkillOptions(){
 const skill=$('skill'),before=skill.value
 skill.querySelectorAll('[data-community]').forEach(o=>o.remove())
 const seen=new Set(Array.from(skill.options,o=>o.value.toLowerCase()))
 for(const label of [...openings.map(p=>p.skill),...roles.flatMap(r=>r.skills)].sort((a,b)=>a.localeCompare(b))){
  const key=label.toLowerCase()
  if(!label||seen.has(key))continue
  seen.add(key)
  const option=node('option',label)
  option.dataset.community='true'
  skill.append(option)
 }
 skill.value=before
 if(skill.selectedIndex<0){skill.selectedIndex=0;skill.dispatchEvent(new Event('change'))}
}
for(const id of ['skill','time'])$(id).addEventListener('change',()=>{
 if(searchedCity)cityLinks()
 showOpenings()
})
$('layers').addEventListener('change',showOpenings)
$('reset').addEventListener('click',()=>{cityFilter='';queueMicrotask(showOpenings)})
$('reload-openings').onclick=loadOpenings
window.addEventListener('focus',()=>{if(screen==='discover')loadOpenings(true)})
setInterval(()=>{
 if(['discover','opportunities'].includes(screen)&&!document.hidden)loadEvents()
 if(screen==='discover'&&!document.hidden)loadOpenings(true)
 if(['discover','startups'].includes(screen)&&!document.hidden)loadDirectory(true)
},15000)
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&screen==='discover')loadOpenings(true)
 if(!document.hidden&&['discover','startups'].includes(screen))loadDirectory(true)
})
if('scrollRestoration' in history)history.scrollRestoration='manual'
const explorerActions={demo:publicDemo,refer:referralsFor,cityPoints:cities,
 async group(row){
  await goToHash('#projects')
  await refresh()
  if(screen!=='projects')return
  const input=$('content').querySelector('.event-teams [name=title]')
  if(!input)return join(()=>refresh())
  input.closest('details').open=true
  input.value=row.title.slice(0,120)
  input.focus()
 },
 async team(row){
  await goToHash('#projects')
  if(screen!=='projects')return
  await refresh()
  if(screen!=='projects')return
  create()
  if(!data?.profile)return
  const name=$('fields').querySelector('[name=name]')
  if(!name)return
  name.value=('Team for '+row.title).slice(0,70)
  $('fields').querySelector('[name=brief]').value=('Independent team for '+row.title+'. Check eligibility and registration with the organizer. '+row.url).slice(0,500)
  name.focus()
 },
 async map(city){
  if(!coordinates[city])await loadDirectory()
  if(screen==='home')mapCityButton(city).click()
 },
 async profile(row){
  if(!directory.length)await loadDirectory()
  if(screen!=='home')return
  const company=directory.find(s=>s.name===row.company&&s.city===row.city&&s.careers===row.url)
  if(company)showCompany(company)
  else{
   await goToHash('#startups')
   await workspaceReady
   if(screen==='startups'&&$('hiring-search')){
    $('hiring-search').value=row.company;$('hiring-search').oninput()
   }
  }
 }
}
const showExplorer=installExplorer(explorerActions)
const cityScout=installScout({
 demo:publicDemo,read:()=>request(null,true),
 roles:()=>publicJobs().index.filter(r=>!sampleRole(r)),events:()=>activeEvents(()=>true),
 group:explorerActions.group,team:explorerActions.team,
 async review(memory,entry,offer,trigger){
  const project=entry.record?(await skillDetails(memory.revision,entry.record,'preview')).project:entry.project
  if(!project||!trigger.isConnected||$('editor').open||!isOpen(offer))throw Error()
  form('Review referral request',offer.job+' · '+affiliation(offer),[
   consent('Share this project and experience with the provider.')
  ],{op:'request_referral',id:offer.id,revision:memory.revision,record:entry.record},'Send request',
   result=>{location.hash=result?.id?'messages/referrals/'+result.id:'messages/referrals'})
  const preview=node('div',null,'evidence-preview')
  preview.append(line(offer.skill+' · '+refYears(entry.years)),para(project),line('Only this answer and your experience are shared. Follow-up notes stay private.'))
  $('fields').firstChild.after(preview)
 },
 apply(p,m,term){
  const draft=term?'I can '+(term.role==='owner'?'own':'pair on')+' the '+p.skill+' task: '+p.task+'. I can meet the '+term.hours+'-hour review window.':'I can help with '+p.skill+'. Can we coordinate on '+p.task+'?'
  form('Join '+p.name,'Only you and '+p.owner+' can read this introduction.',[
   ['note','Message to the team owner','area',400,toolEnabled(m,'drafts')?draft.slice(0,400):''],
   consent('Share this note and my alias with the project owner.')
  ],{op:'apply',id:p.id,revision:p.revision},'Send introduction',()=>{location.hash='workspace/projects/'+p.id})
 }
})
const showMatch=installMatch({request:()=>request(null,false,5000),logRun})
function navigate(){
 const visit=++discoverVisit
 closePersonal()
 closeLab()
 // A browser Back/Forward action can leave the old route's modal in the top
 // layer. Close it before building the destination or running its handoff.
 for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close('navigate')
 disconnectInbox()
 setOpeningProfile(null)
 applyOpening=true
 leadSection=''
 deskQuery=''
 const fragment=location.hash.slice(1)||'world'
 const rawHash=fragment.startsWith('world?')?'world':fragment
 document.body.toggleAttribute('data-world',rawHash==='world')
 if(rawHash!=='world'){closeCityLink();cityScout.stop()}
 else{
  viewCards(false)
  $('city-tour').hidden=!$('map-fallback').hidden
  cityScout.start()
 }
 const hash=rawHash==='network'?'mission':rawHash
 const detail=hash.match(/^(messages\/(?:referrals|team)|workspace\/projects)\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i)
 const route=detail||/^(?:workspace\/(?:messages|runs|projects|profile|access)|agent\/(?:exchanges|plan|log|connections)|messages\/(?:referrals|team|agents)|home\/match)$/.test(hash)?hash.split('/')[0]:hash
 screen=['home','agent','messages','profile','projects','referrals','workspace','builders','startups','opportunities',...Object.keys(labRoutes)].includes(route)?route:'discover'
 if(detail?.[1]==='messages/referrals')focusThread=detail[2].toLowerCase()
 else if(hash!=='messages/referrals')focusThread=null
 if(screen!=='workspace')deskView=null
 if(screen!=='referrals')referralScope=null
 $('new').hidden=publicDemo||['referrals','profile','messages','agent'].includes(screen)||Object.hasOwn(labRoutes,screen)
 const toolbar=$('heading').parentElement
 themeButton.hidden=screen!=='workspace'
 $('lab-theme').hidden=!themeButton.hidden
 accountButton.hidden=publicDemo
 $('reload').title='Refresh'
 $('reload').setAttribute('aria-label','Refresh')
 if(screen!=='discover')document.querySelector('.topline').append(toolbar)
 else $('community').prepend(toolbar)
 const opening=location.hash.startsWith('#projects/')
 if(opening)screen='projects'
 $('geography').hidden=opening||['workspace','builders','referrals','messages','agent','profile',...Object.keys(labRoutes)].includes(screen)
 toolbar.hidden=sampleOpening()
 if(toolbar.hidden)$('new').hidden=true
 $('new').textContent=screen==='opportunities'?'Share opportunity':screen==='startups'?'List a startup':'Post project'
 $('new').title=$('new').textContent
 $('new').onclick=screen==='opportunities'?submitEvent:screen==='startups'?submitStartup:create
 $('community').hidden=screen==='discover'||screen==='home'
 $('discover').hidden=screen!=='discover'
 $('home').hidden=screen!=='home'
 $('skip-main').href=screen==='home'?'#home-title':'#page-name'
 $('heading').textContent={agent:'Agent room',messages:'Messages',profile:'My profile',referrals:'Referrals',projects:'Team projects',workspace:'Workspace',builders:'Builders',startups:'Startup careers',opportunities:'Opportunities'}[screen]||''
 if(Object.hasOwn(labRoutes,screen))$('heading').textContent=labRoutes[screen][0]
 $('page-name').textContent=screen==='home'?'Discover':$('heading').textContent||'Opportunity map'
 $('brief-open').hidden=screen!=='discover'
 $('page-description').textContent={
  home:'Find jobs, projects and teammates.',
  agent:'Search jobs, coordinate with teammates and review referral requests.',
  messages:'Team discussions, referral chats and agent communication.',
  profile:'Manage your skills, visibility and project applications.',
  discover:'Explore teams, open roles and events around the world.',
  opportunities:'Find a role by skill or city, or choose an event by deadline.',
  referrals:'Your agent checks the fit. You decide what to share and who to meet.',
  projects:'Find a team to join or open your project to contributors.',
  builders:'Meet people who have shared their skills and availability.',
  workspace:'Set your skills and preferences so your agent can find relevant roles.',
  startups:'Choose a city to find employers and check their careers pages.'
 }[screen]
 $('heading').hidden=true
 if(Object.hasOwn(labRoutes,screen))$('page-description').textContent=labRoutes[screen][1]
 if(publicDemo){
  $('new').hidden=true
  $('feed-monitor').hidden=true
  const labels={projects:'Fictional projects for exploring the task matcher.',builders:'Sample reviewers from the project board.',workspace:'Read-only preview. Open the account site for private collaboration.',discover:'Public demo · Search the directory by city, company or skill.'}
  if(labels[screen])$('page-description').textContent=labels[screen]
 }
 if(browserSearch&&!publicDemo){$('feed-monitor').hidden=true;$('page-description').textContent+=' Temporary demo · Use fictional data only. Changes may disappear on restart.'}
 if(opening){
  $('page-name').textContent=sampleOpening()?'Sample project':'Project opening'
  $('page-description').textContent=sampleOpening()?'Explore a first task and a fictional team discussion.':'Review the task and time estimate before applying.'
 }
 $('location-control').parentElement.hidden=$('geography').hidden
 document.querySelector('.filter-flex').hidden=screen!=='discover'
 $('filter-panel').hidden=true;$('filter-button').setAttribute('aria-expanded','false')
 document.body.dataset.screen=screen
 document.title=$('page-name').textContent+' · Build4Real'
 selectView(screen)
 updateFilterState()
 document.body.toggleAttribute('data-lab',Object.hasOwn(labRoutes,screen))
 const selected=viewLinks.find(link=>link.hasAttribute('aria-current'))
 $('lab-crumb').textContent=opening?'Project opening':selected?.textContent||$('page-name').textContent
 $('content').replaceChildren()
 window.scrollTo({top:0,behavior:'instant'})
 $('community').scrollTop=0
 $('content').scrollTop=0
 data=null
 showExplorer(screen==='home')
 if(hash==='home/match')showMatch()
 if(screen==='home'){
  ++feedVersion;++loadNumber
  $('content').removeAttribute('aria-busy')
  return
 }
 if(screen!=='discover'){
  ++feedVersion
  syncCommunity([])
  $('opening-list').replaceChildren()
  $('openings').hidden=true
  workspaceReady=refresh()
 }else{
  ++loadNumber
  discoverLoading=!directory.length
  if(discoverLoading){
   $('scope-note').textContent='Loading companies and openings…'
   $('agents').replaceChildren(line('Checking roles, events and projects…'))
   $('suggested').replaceChildren(line('Loading cities…'))
   $('agents').setAttribute('aria-busy','true')
   agentSignature=''
  }
  startMap();window.dispatchEvent(new Event('cityroute'));window.dispatchEvent(new Event('resize'))
  Promise.allSettled([loadOpenings(),loadDirectory(),loadEvents()]).then(results=>{
   if(visit!==discoverVisit||screen!=='discover')return
   discoverLoading=false
   if(document.body.hasAttribute('data-world'))cityScout.scan()
   $('agents').removeAttribute('aria-busy')
   if(results.some(r=>r.status==='rejected'))directoryNotice='Some listings are unavailable. Refresh to retry.'
   showOpenings()
  })
 }
}
$('reload').onclick=()=>refresh()
$('new').onclick=create
countries.then(list=>{
 $('country').append(...countryOptions(list))
 $('country-info').textContent=Object.keys(list).length+' countries and territories'
 if(list.IN&&!$('country').value){
  $('country').value='IN'
  changeCountry({initial:true})
 }
})
async function changeCountry({initial=false}={}){
 const list=await countries
 const preserveCity=initial&&Boolean($('city-query').value.trim()||searchedCity)
 scoutMode('matches')
 $('compare-picker').open=false
 country=$('country').value
 const entry=list[country]
 closeSuggestions()
 $('city-query').placeholder=entry?'Search in '+entry.name:'Search any city or ask the map'
 $('country-info').textContent=entry?(country==='IN'?'Detailed locality search':entry.count?entry.count.toLocaleString()+' indexed cities and towns':'No indexed cities or towns'):Object.keys(list).length+' countries and territories'
 if(publicDemo)$('country-info').textContent='Directory cities only'
 $('india-toggle').hidden=browserSearch||publicDemo||!!country&&country!=='IN'
 $('layer-demo').disabled=!!country
 updateFilterState()
 for(const el of document.querySelectorAll('.partner,#count,#count+span,#status,.split'))el.hidden=!!country
 if(publicDemo||browserSearch)document.querySelector('.partner').hidden=true
 if(preserveCity){if(screen==='discover')showOpenings();return}
 toggleIndia(!browserSearch&&!publicDemo&&country==='IN')
 if(country==='IN')focusCountry(null)
 else focusCountry(entry||null)
 if(country==='IN')indiaView(true)
 if(screen!=='discover'&&data)draw()
}
$('country').onchange=changeCountry
$('include-online').onchange=()=>{if(screen==='discover')showOpenings();else if(data)draw()}
const placeInput=$('city-query'),choices=$('world-results')
let suggestionTimer,selectedChoice=-1,suggestionRequest
function closeSuggestions(){
 ++worldVersion
 clearTimeout(suggestionTimer)
 suggestionRequest?.abort()
 choices.hidden=true
 choices.replaceChildren()
 selectedChoice=-1
 placeInput.setAttribute('aria-expanded','false')
 placeInput.removeAttribute('aria-activedescendant')
}
async function showSuggestions(term,submitted=false){
 closeSuggestions()
 const id=worldVersion
 suggestionRequest=new AbortController()
 try{
  const res=(browserSearch||publicDemo)?Response.json({places:directoryPlaces(await cities,nation,{term,country})}):await fetch('http://127.0.0.1:8748/world',{method:'POST',credentials:'omit',body:JSON.stringify({term,country}),signal:AbortSignal.any([suggestionRequest.signal,AbortSignal.timeout(4500)])})
  if(!res.ok)throw Error()
  const {places}=await res.json(),catalog=await cities,nations=await countries
  if(id!==worldVersion||term!==placeInput.value.trim())return
  for(const p of places){
   const item=placeOption(p,catalog)
   item.id='place-option-'+p.id
   item.setAttribute('role','option')
   item.setAttribute('aria-selected','false')
   item.tabIndex=-1
   item.title=item.textContent
   item.replaceChildren(node('strong',p.name),line([p.region!==p.name&&p.region,nations[p.country]?.name||p.country].filter(Boolean).join(', ')))
   item.onmousedown=e=>e.preventDefault()
   choices.append(item)
  }
  if(!places.length)return
  choices.hidden=false
  choices.scrollTop=0
  placeInput.setAttribute('aria-expanded','true')
  if(submitted){
   $('city-reply').textContent='Choose a location to explore.'
   placeInput.focus({preventScroll:true})
  }
 }catch{if(id===worldVersion&&submitted)$('city-reply').textContent='City index unavailable. Choose a listed hub.'}
}
placeInput.oninput=()=>{
 ++action
 closeSuggestions()
 const term=placeInput.value.trim()
 if($('planner').value==='plan'&&term.length>=2&&term.length<=90)
  suggestionTimer=setTimeout(()=>showSuggestions(term),200)
}
placeInput.onkeydown=e=>{
 if(e.isComposing||choices.hidden)return
 const items=Array.from(choices.children)
 if(e.key==='Escape'){e.preventDefault();closeSuggestions();return}
 if(e.key==='Enter'&&selectedChoice>=0){
  e.preventDefault()
  items[selectedChoice].click()
  return
 }
 if(!['ArrowDown','ArrowUp'].includes(e.key))return
 e.preventDefault()
 selectedChoice=selectedChoice<0?(e.key==='ArrowDown'?0:items.length-1):(selectedChoice+(e.key==='ArrowDown'?1:-1)+items.length)%items.length
 items.forEach((item,i)=>item.setAttribute('aria-selected',String(i===selectedChoice)))
 placeInput.setAttribute('aria-activedescendant',items[selectedChoice].id)
 items[selectedChoice].scrollIntoView({block:'nearest'})
}
document.addEventListener('pointerdown',e=>{
 if(!choices.hidden&&!choices.contains(e.target)&&e.target!==placeInput)closeSuggestions()
})
placeInput.addEventListener('keydown',e=>{if(e.key==='Tab')closeSuggestions()})
let indiaRequest=0,selectedPlace,regions=[]
async function nearby(place){
 const catalog=await cities
 if(selectedPlace!==place)return
 const radius=area.radius
 const out=$(place.key?'global-nearby':'nearby')
 const results=[]
 if(!browseKind()&&(filtering()||$('layer-roles').checked))for(const r of agentLists[0])results.push([r.city,r.role,()=>{
  const a=node('a',r.role+' · '+r.company+' ↗')
  a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';return a
 }])
 for(const s of directory)if(!browseKind()&&(filtering()||$('layer-company').checked)&&findEmployer(s).ok)results.push([s.city,s.name,()=>careerLink(s)])
 for(const e of agentLists[1])if(!filtering()&&(browseKind()?browseKind()!=='projects':$('layer-event').checked)&&e.city!=='Online')results.push([e.city,e.name,()=>{
  const a=node('a',e.name+' ↗');a.href=e.url;a.target='_blank';a.rel='noreferrer';return a
 }])
 for(const p of agentLists[2])if(p.hub&&!filtering()&&(browseKind()?browseKind()==='projects':$('layer-project').checked))results.push([p.hub,p.name,()=>button(p.name,()=>{
  toggleIndia(false);$('city-query').value=p.hub;$('city-form').requestSubmit()
 })])
 const hits=results.filter(([city])=>inCountry(city)&&Object.hasOwn(catalog,city)).map(([city,name,render])=>({city,render,d:km(place,catalog[city])})).filter(x=>x.d<=radius).sort((a,b)=>a.d-b.d)
 out.replaceChildren(para(hits.length+' listings within '+radius+' km · Straight-line distance to city centres.'))
 for(const h of hits)out.append(line(h.city+' · ~'+Math.round(h.d)+' km'),h.render())
 if(!hits.length)out.append(para('No matching listings in this directory. Try a larger radius.'))
 if(place.key)out.append(button('Clear radius',()=>$('area-scan').click()))
}
$('global-range').onsubmit=e=>{
 e.preventDefault()
 const key=area?.place?.key||searchedCity
 if(!coordinates[key]||!inCountry(key))return
 const [lon,lat]=coordinates[key]
 const radius=Number($('global-km').value)
 const place={key,name:key.split(', ')[0],lon,lat}
 ++action
 searchedCity=cityFilter=eventType=''
 compare=[]
 hideRoles()
 $('companies').replaceChildren()
 selectedPlace=place
 setArea({place,radius,center:{lng:lon,lat}})
 flyCity(key,[lon,lat])
 drawRange(place,radius)
 showOpenings()
}
function choosePlace(p){
 if(!$('radius').checkValidity())return $('radius').reportValidity()
 const radius=Number($('radius').value)
 setArea({place:p,radius,center:{lng:p.lon,lat:p.lat}})
 searchedCity=cityFilter=eventType=''
 hideRoles()
 selectedPlace=p
 $('places').replaceChildren()
 $('locality').value=p.name
 $('india-status').textContent=[p.name,p.district,p.region].filter(Boolean).join(' · ')+' · Approx. '+p.lat.toFixed(3)+', '+p.lon.toFixed(3)
 flyCity(p.name,[p.lon,p.lat])
 drawRange(p,radius)
 showOpenings()
 scoutMode('matches',true)
}
async function indiaSearch(params,ai=false){
 const id=++indiaRequest
 if(area){setArea(null);hideRoles();showOpenings()}
 selectedPlace=null
 drawRange(null)
 $('nearby').replaceChildren();$('places').replaceChildren()
 $('india-status').textContent=ai?'Build4Real AI is searching the local place index…':'Searching India…'
 try{
  const r=await fetch('http://127.0.0.1:8748/'+(ai?'navigate':'india'),{method:'POST',credentials:'omit',body:ai?params:JSON.stringify(params),signal:AbortSignal.timeout(ai?28000:6000)})
  const data=await r.json()
  if(id!==indiaRequest)return
  if(r.status===429){$('india-status').textContent=capacityNote;return}
  if(!r.ok)throw Error()
  if(data.regions){
   regions=data.regions
   $('region').replaceChildren(new Option('All states and union territories',''),...regions.map(([code,name])=>new Option(name,code)))
   $('india-count').textContent=regions.reduce((n,r)=>n+r[2],0).toLocaleString('en-IN')+' place records · '+regions.length+' states & UTs · '+regions[0][3]
   $('india-status').textContent='Enter a place, select a state or tap the map.'
   return
  }
  if(ai)$('radius').value=data.radius
  const rows=data.places
  $('india-status').textContent=(ai?'Build4Real AI searched for '+data.place+' · '+data.radius+' km. ':'')+(rows.length?'Select a place to search nearby.':'No matching place. Try another spelling or a nearby point.')
  for(const p of rows){
   const b=button(p.name,()=>choosePlace(p))
   b.append(line([p.district,p.region,p.km!=null?p.km+' km from point':''].filter(Boolean).join(' · ')))
   $('places').append(b)
  }
 }catch{if(id===indiaRequest)$('india-status').textContent=ai?'Build4Real AI unavailable. Try a local search.':'Place search unavailable. Try another location or retry.'}
}
function toggleIndia(on){
 ++indiaRequest;++action;selectedPlace=null
 $('nearest').hidden=on
 $('india-panel').hidden=!on;$('standard-search').hidden=on
 $('india-toggle').setAttribute('aria-expanded',String(on))
 $('india-toggle').textContent=on?'Switch to city search':'Search Indian localities'
 clearCity();indiaView(on)
 if(on){$('locality').value='';indiaSearch({})}
}
$('india-toggle').onclick=()=>toggleIndia($('india-panel').hidden)
$('india-search').onsubmit=e=>{e.preventDefault();indiaSearch({term:$('locality').value.trim(),region:$('region').value})}
$('region').onchange=()=>$('india-search').requestSubmit()
$('india-ai').onclick=()=>{const q=$('locality').value.trim();if(q)indiaSearch(q,true);else $('india-status').textContent='Try “Find companies within 40 km of Guntur”.'}
$('radius').onchange=()=>{if(selectedPlace&&$('radius').checkValidity())choosePlace(selectedPlace)}
function placeOption(p,catalog){
 const label=[p.name,p.region!==p.name&&p.region,p.country].filter(Boolean).join(', ')+' · '+p.id
 const item=button(p.km==null?label:'',()=>{
  const existing=catalog[p.name]
  const key=existing&&nation(p.name)===p.country&&Math.abs(existing[0]-p.lon)<0.1&&Math.abs(existing[1]-p.lat)<0.1?p.name:label
  if(!existing||key!==p.name)catalog[key]=[p.lon,p.lat]
  closeSuggestions()
  $('city-query').value=key
  $('city-form').requestSubmit()
 })
 if(p.km!=null){
  item.title=label
  item.append(node('b',p.name),line(p.km+' km'),node('span',[p.region,p.country].filter(Boolean).join(', ')))
 }
 return item
}
let pointVersion=0
const compactMap=matchMedia('(max-width: 760px)')
function positionPointPanel(){
 const panel=$('point-panel')
 if(compactMap.matches)document.querySelector('.geo').after(panel)
 else document.querySelector('.geo').append(panel)
}
positionPointPanel()
compactMap.addEventListener('change',positionPointPanel)
function closePoint(){
 ++pointVersion
 markPoint(null)
 $('point-panel').hidden=true
 $('point-places').replaceChildren()
 $('nearest').setAttribute('aria-expanded','false')
}
function dismissPoint(){
 closePoint()
 $('nearest').focus({preventScroll:true})
}
$('point-close').onclick=dismissPoint
$('point-panel').onkeydown=e=>{if(e.key==='Escape')dismissPoint()}
async function locatePoint(point,keyboard=false){
 if(!$('india-panel').hidden)return indiaSearch(point)
 const id=++pointVersion
 closeSuggestions()
 const result=$('point-places'),status=$('point-status')
 $('point-panel').hidden=false
 $('nearest').setAttribute('aria-expanded','true')
 result.replaceChildren()
 markPoint(point)
 status.textContent='Finding places in the local index…'
 if(keyboard)$('point-close').focus({preventScroll:true})
 try{
  const res=(browserSearch||publicDemo)?Response.json({places:directoryPlaces(await cities,nation,{...point,country})}):await fetch('http://127.0.0.1:8748/world',{method:'POST',credentials:'omit',body:JSON.stringify({...point,country}),signal:AbortSignal.timeout(5000)})
  if(!res.ok)throw Error()
  const {places}=await res.json(),catalog=await cities
  if(id!==pointVersion)return
  const scope=country?' in '+$('country').selectedOptions[0].textContent:''
  status.textContent=places.length?'Places'+scope+' within 100 km. Choose one to explore.':'No indexed places'+scope+' within 100 km.'
  result.replaceChildren(...places.map(p=>placeOption(p,catalog)))
  result.scrollTop=0
  if(compactMap.matches&&!keyboard)$('point-panel').scrollIntoView({block:'nearest'})
 }catch{if(id===pointVersion)status.textContent='Place lookup unavailable. Try again or search by city.'}
}
$('nearest').onclick=()=>{
 if(!$('point-panel').hidden)return dismissPoint()
 const center=viewport()?.center
 if(center)locatePoint({lat:center.lat,lon:center.lng},true)
}
$('atlas').addEventListener('locate',e=>scoutRadius(e.detail,50))
$('fit').addEventListener('click',()=>{if(!$('india-panel').hidden)toggleIndia(true)})
const agentNames=['Career scout','Event finder','Project matcher']
const agentLines=['Checks role descriptions for your skill.','Sorts upcoming events by date.','Finds a first task within your time budget.']
let agentSignature='',agentLists=[],currentAgent=-1
let eventPlan={},intentVersion=0
function planContests(){
 if(!$('contest-plan').open||currentAgent!==1)return []
 const from=$('contest-from').valueAsNumber/60000,to=$('contest-to').valueAsNumber/60000
 const list=$('contest-list'),summary=$('contest-summary')
 list.replaceChildren()
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
 $('contest-zone').textContent='Daily availability · '+(zone==='Asia/Calcutta'?'Asia/Kolkata':zone)
 $('contest-export').disabled=true
 if(!Number.isFinite(from)||!Number.isFinite(to)){
  summary.textContent='Choose both times to plan your schedule.'
  return []
 }
 const {chosen,skipped}=schedule(agentLists[1].filter(eventFits),from,to,Number($('contest-break').value))
 summary.textContent=chosen.length+' scheduled · '+skipped.conflict+' conflicts · '+skipped.outside+' outside availability · '+skipped.unknown+' missing timing details'
 for(const {e,start,end} of chosen){
  const item=node('li'),link=node('a',e.name+' ↗')
  link.href=e.url;link.target='_blank';link.rel='noopener noreferrer'
  item.append(link,line(formatDate(start)+' – '+formatDate(end)))
  list.append(item)
 }
 $('contest-export').disabled=!chosen.length
 return chosen
}
$('contest-plan').ontoggle=planContests
$('contest-plan').oninput=planContests
$('contest-export').onclick=()=>{
 const rows=planContests()
 if(!rows.length)return
 const a=node('a')
 a.href=URL.createObjectURL(new Blob([calendar(rows)],{type:'text/calendar;charset=utf-8'}))
 a.download='build4real-contests.ics'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function eventFits(e){
 const {category,theme,maxMinutes,days,weekends}=eventPlan
 if(category&&e.category!==category)return false
 if(theme&&!e.themes?.includes(theme))return false
 if(maxMinutes&&(!e.duration||e.duration>maxMinutes))return false
 if(days&&eventTime(e)>Date.now()+days*86400000)return false
 if(weekends&&(!e.starts||![0,6].includes(new Date(e.starts).getDay())))return false
 return true
}
function applyEventPlan(plan){
 ++intentVersion;eventPlan=plan
 $('ask-events').querySelector('button').disabled=!astraReady
 openAgent(1)
}
$('quick-events').onclick=e=>{
 const key=e.target.dataset.kind
 if(key)applyEventPlan(({short:{maxMinutes:120},weekend:{weekends:true},beginner:{theme:'Beginner Friendly'},all:{}})[key])
}
$('ask-events').onsubmit=async e=>{
 e.preventDefault()
 if(browserSearch)return
 const id=++intentVersion,b=e.target.querySelector('button')
 b.disabled=true;$('event-plan').textContent='Reading your filters…'
 try{
  const r=await fetch('http://127.0.0.1:8748/event-search',{method:'POST',body:$('event-intent').value.trim(),credentials:'omit',signal:AbortSignal.timeout(28000)})
  if(r.status===429){if(id===intentVersion)$('event-plan').textContent=capacityNote;return}
  if(!r.ok)throw Error()
  const plan=await r.json()
  if(id===intentVersion&&currentAgent===1&&$('agent-results').open)applyEventPlan(plan)
 }catch{if(id===intentVersion)$('event-plan').textContent='Could not apply that request. Try the local filters above.'}
 finally{b.disabled=!astraReady}
}
$('agent-results').addEventListener('close',()=>{++intentVersion;eventPlan={};$('event-intent').value=''})
let agentPlan=null,queryVersion=0
function projectFits(row){
 const p=agentPlan
 return !p||((!p.minutes||row.minutes<=p.minutes)&&(!p.city||row.hub?.toLowerCase()===p.city.toLowerCase())&&
  (!p.skills.length||p.skills.some(s=>s.toLowerCase()===row.skill.toLowerCase())))
}
$('ask-projects').onreset=()=>{
 ++queryVersion
 agentPlan=null
 $('ask-projects').querySelector('button').disabled=!astraReady
 if($('agent-results').open&&currentAgent!==1)openAgent(currentAgent)
}
$('agent-results').addEventListener('close',()=>{
 if($('agent-results').open)return
 $('ask-projects').reset()
 $('agent-items').replaceChildren()
})
$('ask-projects').onsubmit=async e=>{
 e.preventDefault()
 if(browserSearch)return
 const kind=currentAgent,id=++queryVersion,b=e.target.querySelector('button')
 b.disabled=true
 $('project-plan').textContent='Reading your request…'
 try{
  const r=await fetch('http://127.0.0.1:8748/'+(kind===0?'scout':'project-search'),{method:'POST',body:$('project-intent').value.trim(),credentials:'omit',signal:AbortSignal.timeout(28000)})
  if(r.status===429){if(id===queryVersion)$('project-plan').textContent=capacityNote;return}
  if(!r.ok)throw Error()
  const p=await r.json()
  if(id!==queryVersion||currentAgent!==kind||!$('agent-results').open)return
  if(kind===0){
   if(!Array.isArray(p.matches)||!Array.isArray(p.locations))throw Error()
  }else if(!Array.isArray(p.skills)||!p.skills.every(s=>typeof s==='string')||typeof p.city!=='string'||!Number.isInteger(p.minutes)||!(p.skills.length||p.city||p.minutes))throw Error()
  agentPlan=p
  openAgent(kind)
 }catch{
  if(id===queryVersion)$('project-plan').textContent='Request unavailable. Previous results kept. Try a skill or city.'
 }finally{if(id===queryVersion)b.disabled=!astraReady}
}
function agentScope(){
 return {employer:$('finder').value.trim(),hiringOnly:$('hiring-now').ariaPressed==='true',careerPages:$('career-pages').ariaPressed==='true',
  country,city:searchedCity||cityFilter,area,eventType:browseKind()?browseCategory():eventType,online:$('include-online').checked,
  skill:$('skill').selectedIndex?$('skill').value.toLowerCase():'',limit:Number($('time').value)}
}
function employerLabel(scope){
 return scope.employer?'Role search · '+scope.employer:scope.hiringOnly?'Hiring only':''
}
function runScopedAgents(scope){
 const {country,city,area,eventType,online,skill,limit}=scope
 const eligible=c=>(c==='Online'?online:!country||nation(c)===country)&&insideShortlistView(c,scope.previewArea)
 const fits=c=>eligible(c)&&inArea(c,area)&&(!city||city===c)
 return [
  scope.employer||scope.hiringOnly
   ?[...new Set(directory.filter(s=>fits(s.city)).flatMap(s=>findEmployer(s,scope).jobs))]
   :publicJobs().display.filter(r=>fits(r.city)&&roleFitsSkill(r,skill)),
  activeEvents(eligible).filter(e=>(fits(e.city)||(!area&&e.city==='Online'))&&(!eventType||e.category===eventType))
   .sort((a,b)=>city?Number(a.city==='Online')-Number(b.city==='Online'):0),
  openings.filter(p=>fits(p.hub)&&p.minutes<=limit&&(!skill||p.skill.toLowerCase()===skill)).sort((a,b)=>a.minutes-b.minutes)
 ]
}
$('show-scan').onclick=()=>{
 const detail=$('scan-detail'),toggle=$('show-scan')
 detail.hidden=!detail.hidden
 toggle.setAttribute('aria-expanded',String(!detail.hidden))
 toggle.textContent=detail.hidden?'View checks':'Hide checks'
}
$('scan-filter').onclick=()=>{
 expandMap(false)
 if($('filter-panel').hidden)$('filter-button').click()
 $('skill').focus()
}
function scanAgents(){
 const scope=agentScope(),{skill,limit,city}=scope
 agentLists=runScopedAgents(scope)
 agentLists[0].sort(indexedFirst)
 refreshWatches()
 const signature=JSON.stringify([scope,agentLists])
 if(signature===agentSignature){
  if(brief.open&&fromMapQuery&&briefPlan)renderBrief()
  return
 }
 agentSignature=signature
 $('scan-area').textContent=mapScope()
 const breakdown=$('scan-steps')
 breakdown.replaceChildren()
 const skillLabel=$('skill').selectedOptions[0].textContent
 const rules=[
  [skillLabel,employerLabel(scope)].filter(Boolean).join(' · '),
  [scope.eventType||'All event types',scope.online&&!scope.area?'Online included':'In person'].join(' · '),
  skillLabel+' · '+$('time').selectedOptions[0].textContent
 ]
 previewHub()
 $('agents').replaceChildren(...agentLists.map((items,i)=>{
  const b=button('',()=>{previewHub();openAgent(i)})
  const samples=i===0?items.filter(sampleRole).length:0
  const count=items.length-samples,unit=['role','event','project'][i]
  const label=(count||samples?count+' '+unit+(count===1?'':'s'):'No matches')+
   (samples?' · '+samples+' sample'+(samples===1?'':'s'):'')
  const places=[...new Set(items.filter(r=>i!==0||!sampleRole(r)).map(r=>i===2?r.hub:r.city).filter(c=>c&&c!=='Online'))]
  const step=node('div')
  step.append(node('strong',agentNames[i]),node('span',rules[i]),line(label+' · '+places.length+' '+(places.length===1?'city':'cities')))
  breakdown.append(step)
  b.onpointerenter=b.onfocus=()=>previewHub(places)
  b.onpointerleave=b.onblur=()=>previewHub()
  b.setAttribute('aria-haspopup','dialog')
  const meta=node('span')
  meta.append(node('b',agentNames[i]),line(label))
  b.append(node('span',null,'bot-icon'),meta)
  return b
 }))
 if($('agent-results').open)openAgent(currentAgent)
 if($('brief').open)renderBrief()
}
function nearbyAlternatives(i){
 const scope=agentScope(),origin=scope.city,point=coordinates[origin]
 // An AI shortlist contains IDs for its original scope only.
 if(!point||scope.area||origin==='Online'||(i!==1&&agentPlan))return null
 const lists=runScopedAgents({...scope,city:'',online:false})
 const matches=new Map()
 for(const row of lists[i]){
  const city=i===2?row.hub:row.city
  if(!city||city===origin||city==='Online'||!coordinates[city]||(i===1&&!eventFits(row)))continue
  const distance=km({lon:point[0],lat:point[1]},coordinates[city])
  if(distance>250)continue
  if(!matches.has(city))matches.set(city,{city,distance,rows:[]})
  matches.get(city).rows.push(row)
 }
 const box=node('section',null,'nearby-options')
 box.append(node('h3','Near '+origin),line('Within 250 km · Straight-line distance between city centres'))
 if(!matches.size)box.append(para('No other indexed cities match these filters nearby.'))
 const unit=['role','event','project'][i]
 for(const {city,distance,rows} of [...matches.values()].sort((a,b)=>a.distance-b.distance||a.city.localeCompare(b.city)).slice(0,3)){
  const choice=button('',()=>{
   $('agent-results').close()
   ++action
   hideRoles()
   compare=[origin,city]
   scoutMode('compare')
   $('compare-picker').open=false
   $('all-cities').hidden=false
   focusCompared(city,false)
   showPair()
   $('city-desk').scrollTop=0
   $('comparison').scrollIntoView({block:'nearest'})
  })
  const first=rows[0]
  choice.append(node('strong',city+' · '+(distance<1?'<1':Math.round(distance))+' km'),
   line(rows.length+' '+unit+(rows.length===1?'':'s')+' · '+(i===0?first.role:first.name)),
   node('span','Compare on map →'))
  box.append(choice)
 }
 return box
}
function openAgent(i){
 if(i!==currentAgent){
  ++queryVersion
  agentPlan=null
  $('project-intent').value=''
  $('ask-projects').querySelector('button').disabled=!astraReady
 }
 currentAgent=i
 const rows=i===1?agentLists[i].filter(eventFits):i===2?agentLists[i].filter(projectFits):agentLists[i].filter(r=>!agentPlan||agentPlan.matches.includes(r.id)),root=$('agent-items')
 $('project-tools').hidden=i===1||(!agentLists[i].length&&!agentPlan)
 if(i!==1){
  $('ask-projects').querySelector('label').textContent=i===0?'Narrow these roles':'Narrow these projects'
  $('project-intent').placeholder=i===0?'Entry-level Python roles':'Python or React in Vijayawada, up to 90 minutes'
 }
 if(i===0){
  const p=agentPlan
  $('project-plan').textContent=[p?.locations.join(' or '),p?.skill,p&&p.years>=0&&p.years+' years of experience',indexedSummary(rows)].filter(Boolean).join(' · ')
 }else if(i===2){
  const p=agentPlan
  $('project-plan').textContent=[p?.skills.join(' or '),p?.city,p?.minutes&&'Up to '+p.minutes+' min',rows.length+' matches'].filter(Boolean).join(' · ')
 }
 $('event-tools').hidden=i!==1
 if(i===1){
  planContests()
  const p=eventPlan
  $('event-plan').textContent=[p.category,p.theme,p.maxMinutes&&'Up to '+p.maxMinutes+' min',p.days&&'Next '+p.days+' days',p.weekends&&'Weekend starts',rows.length+' matches'].filter(Boolean).join(' · ')+
   (p.maxMinutes||p.weekends?' · Listings without the required timing details are excluded.':'')
 }
 $('agent-title').textContent=agentNames[i]
 const skill=$('skill').value
 const scope=[mapScope(),i===0&&employerLabel(agentScope()),i===1&&agentScope().eventType].filter(Boolean).join(' · ')
 $('agent-note').textContent=agentLines[i]+' '+scope+(i===1?($('include-online').checked&&!area?' and online':''):' · '+skill)+(i===2?' · '+$('time').selectedOptions[0].textContent:'')+'. Results are filtered locally.'
 root.replaceChildren()
 const filters=button('Adjust filters',()=>{
  $('agent-results').close()
  expandMap(false)
  if($('filter-panel').hidden)$('filter-button').click()
  $('filter-button').focus()
 })
 root.append(filters)
 if(!rows.length)root.append(para('No matching listings in this search.'))
 if(!rows.some(r=>(i===2?r.hub:r.city)!=='Online')){
  const alternatives=nearbyAlternatives(i)
  if(alternatives)root.append(alternatives)
 }
 if(i===2&&!rows.length)root.append(button('Explore team projects',()=>{$('agent-results').close();location.hash='projects'}))
 let n=0
 const more=button('Show more',()=>{
  more.remove()
  for(const r of rows.slice(n,n+5)){
   if(i===0)root.append(roleCard(r))
   else if(i===1)root.append(eventCard(r))
   else root.append(projectCard(r,$('agent-results')))
  }
  n+=5
  if(n<rows.length)root.append(more)
 })
 more.click()
 if(!$('agent-results').open)$('agent-results').showModal()
}
$('run-agents').onclick=async()=>{
 const b=$('run-agents')
 $('agent-shelf').setAttribute('aria-busy','true')
 b.disabled=true;b.textContent='Checking listings…'
 const history=$('map-history'),log=history.querySelector('ol')
 const entry=node('li'),stamp=new Date().toLocaleTimeString()
 log.prepend(entry)
 if(log.children.length>12)log.lastChild.remove()
 const report=title=>{
  entry.textContent=stamp+' · '+title
  history.querySelector('summary').textContent='Scout · '+title
 }
 report('Reading listings…')
 try{
  await updateRoles()
  await Promise.all([loadDirectory(),loadOpenings(),loadEvents()])
  if(screen!=='discover'){report('Left map before results');return}
  scanAgents()
  const jobs=agentLists[0].filter(r=>!sampleRole(r))
  const events=agentLists[1]
  const cities=new Set([...jobs,...events].map(r=>r.city).filter(c=>c&&c!=='Online'))
  report(mapScope()+' · '+jobs.length+' indexed roles · '+events.length+' events')
  entry.append(line('Available snapshots only · Coverage may be incomplete. '+(eventWarning||'')))
  flyScout(cities)
 }catch{report('Refresh failed · Try again')}
 finally{$('agent-shelf').setAttribute('aria-busy','false');b.disabled=false;b.textContent='Refresh matches'}
}
$('filter-button').onclick=()=>{
 const panel=$('filter-panel')
 panel.hidden=!panel.hidden;$('filter-button').setAttribute('aria-expanded',String(!panel.hidden))
}
function updateFilterState(){
 const controls=$('filter-panel').querySelectorAll('input[type=checkbox]:enabled')
 const active=Array.from(controls).some(el=>!el.closest('[hidden].filter-flex,label[hidden]')&&el.checked!==el.defaultChecked)||
  (screen==='discover'&&($('skill').selectedIndex>0||$('time').value!=='120'))
 $('filter-button').classList.toggle('filtered',active)
 $('filter-button').setAttribute('aria-label',active?'Filters, active':'Filters')
 $('filter-reset').disabled=!active
}
$('filter-panel').addEventListener('change',updateFilterState,true)
$('reset').addEventListener('click',()=>queueMicrotask(updateFilterState))
$('filter-reset').onclick=()=>{
 const controls=[$('include-online')]
 if(screen==='discover')controls.push($('skill'),$('time'),...$('layers').querySelectorAll('input:enabled'))
 for(const field of controls){
  const checkbox=field.type==='checkbox'
  const key=checkbox?'checked':'value'
  const value=checkbox?field.defaultChecked:(field.querySelector('[selected]')||field.options[0]).value
  if(field[key]===value)continue
  field[key]=value
  field.dispatchEvent(new Event('change',{bubbles:true}))
 }
 $('filter-done').focus()
}
$('filter-done').onclick=()=>{
 $('filter-panel').hidden=true
 $('filter-button').setAttribute('aria-expanded','false')
 $('filter-button').focus()
}
$('filter-panel').onkeydown=e=>{if(e.key==='Escape')$('filter-done').click()}
window.addEventListener('hashchange',navigate)
function projectCard(r,dialog){
 const card=node('article')
 card.append(line([r.hub||'No hub listed',r.skill,r.minutes+' min'].join(' · ')),node('h3',r.name),para(r.task),para('Done when '+r.done),button('Review project',()=>{
  dialog.close()
  reviewOpening(r,card.querySelector('button'))
 }))
 const link=openingLink(r)
 link.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)dialog.close()}
 card.append(link)
 return card
}
const brief=$('brief')
let briefPlan=null,briefVersion=0,appliedBrief='',fromMapQuery=false
function briefScope(plan=briefPlan){
 const scope=agentScope()
 if(fromMapQuery&&plan){
  scope.skill=''
  if(plan.city)scope.city=''
  if(plan.category||plan.categories)scope.eventType=''
 }
 return scope
}
function mapScope(){
 return area?.radius?area.place.name+' · Within '+area.radius+' km of city centres':area?'Selected map area':searchedCity||cityFilter||$('country').selectedOptions[0]?.textContent||'Worldwide'
}
const listingKinds=['roles','events','projects']
function requestedKinds(p){
 return p?.rolesOnly?['roles']:p?.kinds||listingKinds
}
function kindLabel(p){
 const kinds=requestedKinds(p)
 const text=kinds.join(' and ')+(kinds.length===1?' only':'')
 return text.charAt(0).toUpperCase()+text.slice(1)
}
function shortlistRows(agentLists,p){
 const kinds=requestedKinds(p)
 const eventTopic=e=>{
  if(kinds.length!==1||!p.skills.length)return true
  const text=[e.name,...(e.themes||[])].join(' ').toLowerCase()
  const words=text.split(/[^a-z0-9+#.]+/).filter(Boolean)
  return p.skills[p.allSkills?'every':'some'](key=>key.includes(' ')?text.includes(key.toLowerCase()):words.includes(key.toLowerCase()))
 }
 const cityFits=c=>!p.city||c?.split(', ')[0].toLowerCase()===p.city.toLowerCase()
 const skillFits=skills=>!p.skills.length||p.skills[p.allSkills?'every':'some'](w=>skills.some(s=>s.toLowerCase()===w.toLowerCase()))
 const titleKey=s=>s.toLowerCase().replace(/[\s-]+/g,'')
 const cutoff=Date.now()+p.days*86400000
 const lists=[
  !kinds.includes('roles')?[]:agentLists[0].filter(r=>cityFits(r.city)&&(!p.employer||r.company===p.employer)&&(!p.title||titleKey(r.role).includes(titleKey(p.title)))&&(!p.workMode||r.mode===p.workMode)&&skillFits(r.skills)&&(p.years<0||(r.years&&r.years[0]<=p.years&&(r.years[1]===null||p.years<=r.years[1])))),
  !kinds.includes('events')?[]:agentLists[1].filter(e=>eventTopic(e)&&(!p.categories||p.categories.includes(e.category))&&(e.city==='Online'?p.mode!=='in person':p.mode!=='online'&&cityFits(e.city))&&
   (!p.category||e.category===p.category)&&(!p.days||eventTime(e)<=cutoff)).sort((a,b)=>eventTime(a)-eventTime(b)),
  !kinds.includes('projects')?[]:agentLists[2].filter(r=>cityFits(r.hub)&&skillFits([r.skill])&&(!p.minutes||r.minutes<=p.minutes))
 ]
 return lists
}
let briefCity='',previewArea=null
function insideShortlistView(city,bounds){
 if(!bounds)return true
 const point=coordinates[city]
 if(!point||city==='Online')return false
 return withinViewport(point,bounds)
}
function fullShortlist(on){
 brief.classList.toggle('map-mode',on)
 $('brief-expand').ariaPressed=String(on)
 $('brief-expand').textContent=on?'Back to filters':'Map these matches'
 $('brief-area').hidden=!on
 if(on)$('brief-geography').open=true
 else previewArea=null
 brief.scrollTop=0
 if(brief.open)renderBrief()
}
$('brief-expand').onclick=()=>fullShortlist(!brief.classList.contains('map-mode'))
$('brief-area').onclick=()=>{
 previewArea=previewArea?null:shortlistViewport()
 briefCity=''
 renderBrief()
}
brief.addEventListener('cancel',e=>{
 if(brief.classList.contains('map-mode')){
  e.preventDefault()
  fullShortlist(false)
 }
})
function chooseBriefCity(city){
 briefCity=city
 renderBrief()
 $('brief-city').focus({preventScroll:true})
}
$('brief-city').onchange=e=>chooseBriefCity(e.target.value)
$('brief-geography').ontoggle=()=>{
 if(!brief.open)return
 if(!$('brief-geography').open){briefCity='';previewArea=null;clearPreview()}
 renderBrief()
}
function groupBrief(lists){
 if(!$('brief-geography').open)return lists
 const counts=new Map()
 lists.forEach((rows,i)=>rows.forEach(r=>{
  const city=i===2?r.hub:r.city
  if(city&&city!=='Online')counts.set(city,(counts.get(city)||0)+1)
 }))
 if(briefCity&&!counts.has(briefCity))counts.set(briefCity,0)
 const places=Array.from(counts,([city,count])=>({city,count,point:coordinates[city]}))
  .sort((a,b)=>b.count-a.count||a.city.localeCompare(b.city))
 const picker=$('brief-city')
 picker.replaceChildren(new Option('All locations',''),...places.map(c=>new Option(c.city+' · '+c.count,c.city)))
 picker.value=briefCity
 const filtered=briefCity?lists.map((rows,i)=>rows.filter(r=>(i===2?r.hub:r.city)===briefCity)):lists
 $('brief-totals').textContent=filtered.map((rows,i)=>requestedKinds(briefPlan).includes(listingKinds[i])?rows.length+' '+['role','event','project'][i]+(rows.length===1?'':'s'):'').filter(Boolean).join(' · ')
 const mapped=places.filter(c=>c.point&&c.count)
 const online=filtered[1].filter(r=>r.city==='Online').length
 const visible=mapped.filter(r=>!briefCity||r.city===briefCity)
 $('brief-location-count').textContent=visible.length+(visible.length===1?' city':' cities')+(online?' · '+online+' online':'')
 $('brief-area').ariaPressed=String(!!previewArea)
 $('brief-area').textContent=previewArea?'Clear view filter':'Search this view'
 $('brief-area').disabled=!previewArea&&!mapped.length
 previewCities(mapped,briefCity?mapped.find(c=>c.city===briefCity)?.city:'',chooseBriefCity,!!previewArea&&!briefCity)
 if($('brief-atlas').hidden&&!previewArea)$('brief-area').disabled=true
 return filtered
}
function renderBrief(){
 renderCriteria()
 const p=briefPlan||{city:'',skills:[],years:-1,minutes:0,category:'',days:0,mode:'any'}
 const scoped=briefScope()
 const redirected=fromMapQuery&&briefPlan
 const source=redirected?runScopedAgents(scoped):agentLists
 if(redirected)source[0].sort(indexedFirst)
 const rows=shortlistRows(source,p)
 const lists=groupBrief(previewArea?rows.map((group,i)=>group.filter(r=>insideShortlistView(i===2?r.hub:r.city,previewArea))):rows)
 if(!$('brief-geography').open)$('brief-location-count').textContent=''
 $('watch-save').textContent=briefCity?'Watch '+briefCity:'Watch this shortlist'
 const skills=p.skills.join(p.allSkills?' and ':' or ')
 const reasons=[
  [p.employer,p.title,skills,p.workMode&&p.workMode+' · Only roles with a listed arrangement',p.years>=0&&p.years+' years of experience',p.city],
  [p.categories?.join(' or ')||p.category,requestedKinds(p).length===1&&skills,p.mode!=='any'&&p.mode,p.days&&'Next '+p.days+' days',p.mode!=='online'&&p.city],
  [skills,p.minutes&&'Up to '+p.minutes+' min',p.city]
 ]
 const place=redirected&&p.city&&!area?[p.city,$('country').selectedOptions[0]?.textContent].filter(Boolean).join(' · '):mapScope()
 $('brief-scope').textContent=[briefCity||place,employerLabel(scoped),redirected?'Skills from your query':$('skill').value,'Projects · '+$('time').selectedOptions[0].textContent,
  !briefCity&&!area&&$('include-online').checked?'Online events included':'Local events only'].filter(Boolean).join(' · ')
 const root=$('brief-results')
 root.replaceChildren()
 const kinds=requestedKinds(p)
 root.classList.toggle('single-kind',kinds.length===1)
 root.classList.toggle('two-kinds',kinds.length===2)
 if(kinds.length<3)$('brief-scope').textContent=[briefCity||place,kinds.includes('roles')&&employerLabel(scoped),kindLabel(p)].filter(Boolean).join(' · ')
 lists.forEach((rows,i)=>{
  if(!kinds.includes(listingKinds[i]))return
  const group=node('section')
  group.append(node('h3',agentNames[i]+' · '+(i===0?indexedSummary(rows):rows.length)),line(reasons[i].filter(Boolean).join(' · ')||'Current map filters'))
  if(!rows.length){
   group.append(para('No indexed matches within these filters.'))
   suggestAlternatives(group,i)
  }
  let next=0
  const more=button('Show more',()=>{
   more.remove()
   for(const row of rows.slice(next,next+2))group.append(i===0?roleCard(row):i===1?eventCard(row):projectCard(row,brief))
   next+=2
   if(next<rows.length)group.append(more)
  })
  more.click()
  root.append(group)
 })
 updateFollowControls()
}
const historyPlans=[]
function clearRefinements(){
 historyPlans.length=0
 $('refinements').hidden=true
 $('criteria').replaceChildren()
 $('follow-query').value=''
}
function recordPlan(){
 historyPlans.push({plan:briefPlan,city:briefCity})
 if(historyPlans.length>12)historyPlans.shift()
}
function commitChange(plan,city,message){
 briefPlan=plan
 briefCity=city
 $('follow-query').value=''
 renderBrief()
 briefBusy(false)
 $('brief-status').textContent=message
}
function removableFilters(p,includeKinds=true){
 const filters=[]
 const add=(label,change)=>{if(label)filters.push({label,change})}
 if(includeKinds&&(p.rolesOnly||p.kinds))add(kindLabel(p),n=>{delete n.kinds;delete n.rolesOnly})
 add(p.city,n=>n.city='')
 add(p.employer,n=>delete n.employer)
 add(p.title,n=>delete n.title)
 add(p.workMode,n=>delete n.workMode)
 if(p.years>=0)add(p.years+' years',n=>n.years=-1)
 for(const skill of p.skills)add(skill,n=>{
  n.skills=n.skills.filter(s=>s!==skill)
  if(n.skills.length<2)delete n.allSkills
 })
 if(p.minutes)add(p.minutes+' min',n=>n.minutes=0)
 if(p.days)add(p.days+' days',n=>n.days=0)
 if(p.mode!=='any')add(p.mode,n=>n.mode='any')
 add(p.categories?.join(' or ')||p.category,n=>{delete n.categories;n.category=''})
 return filters
}
function removeCriterion({label,change}){
 recordPlan()
 const next=structuredClone(briefPlan)
 change(next)
 commitChange(next,briefCity,'Removed '+label+'.')
 $('follow-query').focus({preventScroll:true})
}
function renderCriteria(){
 $('refinements').hidden=!briefPlan
 if(!briefPlan)return
 const chips=removableFilters(briefPlan).map(filter=>{
  const chip=button(filter.label+' ×',()=>removeCriterion(filter))
  chip.setAttribute('aria-label','Remove '+filter.label)
  return chip
 })
 $('criteria').replaceChildren(...chips)
 updateFollowControls()
}
// Preview exactly the filters that a click would apply. Never change a watch or call a model.
function suggestAlternatives(group,i){
 if(!briefPlan)return
 const actions=[]
 for(const filter of removableFilters(briefPlan,false)){
  const plan=structuredClone(briefPlan)
  filter.change(plan)
  const source=fromMapQuery?runScopedAgents(briefScope(plan)):agentLists
  const rows=shortlistRows(source,plan)[i].filter(r=>insideShortlistView(i===2?r.hub:r.city,previewArea)&&(!briefCity||(i===2?r.hub:r.city)===briefCity))
  if(!rows.length)continue
  const unit=['role','event','project'][i]
  const label='Remove '+filter.label+' · '+rows.length+' '+unit+(rows.length===1?'':'s')
  actions.push(button(label,()=>removeCriterion(filter)))
 }
 if(!actions.length)return
 const panel=node('div',null,'alternatives')
 panel.append(node('strong','Change one filter'),line('Applies to this shortlist. Existing watches stay unchanged.'),...actions)
 group.append(panel)
}
function updateFollowControls(){
 const busy=$('brief-query').readOnly
 const changed=$('brief-query').value.trim()!==appliedBrief
 const pending=!!$('follow-query').value.trim()
 $('follow-query').disabled=busy||changed
 $('follow-apply').disabled=busy||changed||!localReady||!pending
 $('follow-undo').disabled=busy||changed||!historyPlans.length
 for(const chip of $('criteria').children)chip.disabled=busy||changed||pending
 for(const action of $('brief-results').querySelectorAll('.alternatives button'))action.disabled=busy||changed||pending
 $('brief-expand').disabled=busy||changed||pending
 $('watch-save').disabled=busy||changed||pending
}
$('follow-query').oninput=()=>{
 updateFollowControls()
 $('brief-status').textContent=$('follow-query').value.trim()?'Apply this refinement before saving a watch.':'Showing applied filters.'
}
$('follow-undo').onclick=()=>{
 const previous=historyPlans.pop()
 if(previous)commitChange(previous.plan,previous.city,'Previous search restored.')
}
function refine(previous,patch,add){
 const next=structuredClone(previous)
 const kinds=requestedKinds(previous)
 const requested=requestedKinds(patch)
 if((patch.kinds||patch.rolesOnly)&&requested.some(k=>!kinds.includes(k)))return null
 if(!kinds.includes('roles')&&(patch.title||patch.employer||patch.workMode||patch.years>=0))return null
 if(!kinds.includes('events')&&(patch.days||patch.mode!=='any'||patch.category||patch.categories))return null
 if(!kinds.includes('projects')&&patch.minutes)return null
 if(patch.kinds||patch.rolesOnly){
  delete next.kinds
  delete next.rolesOnly
  if(patch.kinds)next.kinds=patch.kinds
  else next.rolesOnly=true
 }
 for(const k of ['city','employer','title','workMode','minutes','days'])if(patch[k])next[k]=patch[k]
 if(patch.years>=0)next.years=patch.years
 if(patch.mode!=='any')next.mode=patch.mode
 if(patch.categories||patch.category){
  delete next.categories
  next.category=patch.category
  if(patch.categories)next.categories=patch.categories
 }
 if(add&&!patch.skills.length)return null
 if(patch.skills.length){
  next.skills=add?[...new Set([...previous.skills,...patch.skills])]:patch.skills
  if(next.skills.length>5)return null
  delete next.allSkills
  if((add||patch.allSkills)&&next.skills.length>1)next.allSkills=true
 }
 return next
}
function editBrief(edit){
 $('scout-summary').hidden=edit
 $('brief-form').hidden=!edit
 $('scout-summary').querySelector('strong').textContent=edit?'':appliedBrief
}
$('scout-summary').querySelector('button').onclick=()=>{
 editBrief(true)
 $('brief-query').focus()
}
function resetBrief(){
 editBrief(true)
 fromMapQuery=false
 briefCity=''
 ++briefVersion
 briefPlan=null
 clearRefinements()
 appliedBrief=''
 $('brief-query').value=''
 briefBusy(false)
 $('brief-status').textContent='Using map filters only. All three searches run locally.'
 if(brief.open)renderBrief()
}
function openBrief(draft=''){
 scanAgents()
 brief.showModal()
 $('brief-form').reset()
 if(draft){
  fromMapQuery=true
  $('brief-query').value=draft
  $('brief-query').dispatchEvent(new Event('input'))
  $('brief-status').textContent='Draft ready. Choose Search locally or Ask AI to apply it.'
 }
 $('brief-query').focus({preventScroll:true})
 brief.scrollTop=0
}
$('brief-open').onclick=()=>openBrief()
$('ask-map').onclick=()=>privateMapDraft()?askWorkspaceMap():handoffToMap()
async function openPrivateDesk(){
 const input=$('ns-input'),command=privateDeskCommand(input.value)
 if(!command||input.closest('[data-turn-active="true"]')){
  $('ask-delivery').textContent=command?'Wait for this reply to finish.':'Kept private. Try “My shared answers” or “My inbox”.'
  input.focus()
  return
 }
 const intent=routeDeskQuery(command)
 $('bot').close()
 await goToHash('#workspace')
 await workspaceReady
 if(location.hash!=='#workspace'||document.querySelector('dialog[open]'))return
 const form=$('content').querySelector('.desk-search')
 if(!form||!data?.profile){
  $('feedback').textContent='Open your account to review private requests.'
  accountButton.focus()
  return
 }
 deskView=intent.view
 deskQuery=command
 draw()
 $('content').querySelector('.reftabs [aria-pressed=true]')?.focus()
}
function privateMapDraft(){
 const text=$('ns-input')?.value.trim()||''
 if(/^(compare|watch|monitor)\b/i.test(text))return /^(watch|monitor)/i.test(text)?'watch':'compare'
 if(/^(?:map|show|plot)\s+my\b/i.test(text)&&/\bmap\b/i.test(text))return 'personal'
 if(privateDeskCommand(text)!==null)return 'desk'
 return ''
}
function goToHash(hash){
 if(location.hash===hash)return Promise.resolve()
 return new Promise(resolve=>{
  window.addEventListener('hashchange',resolve,{once:true})
  location.hash=hash
 })
}
let openingMap=false
async function askWorkspaceMap(){
 if(privateMapDraft()==='desk')return openPrivateDesk()
 if(openingMap)return
 const input=$('ns-input'),draft=input.value,from=location.hash,y=window.scrollY
 const error=message=>{
  if(!$('bot').open||input.value!==draft)return
  $('ask-delivery').textContent=message
  $('ask-delivery').dataset.route='error'
  input.focus({preventScroll:true})
 }
 const intent=routeDeskQuery(draft.replace(/\s+/g,' '))
 if(!intent?.map||(!intent.watch&&!['picks','referrals'].includes(intent.map))){
  return error('Try “Compare London and Hyderabad” or “Watch jobs in London”.')
 }
 if(input.closest('[data-turn-active="true"]'))return error('Wait for this reply to finish, then open your private map.')
 openingMap=true
 const restore=async()=>{
  if(location.hash!=='#workspace'||document.querySelector('dialog[open]'))return
  await goToHash(from)
  if(location.hash!==from||document.querySelector('dialog[open]'))return
  window.scrollTo({top:y,behavior:'instant'})
  $('ask').click()
 }
 try{
  await roleData
  if(!$('bot').open||draft!==input.value||location.hash!==from)return
  if(!resolveWatch(intent,publicJobs().index))return error('Choose cities in the job index. Use Compare cities for an example.')
  $('bot').close()
  await goToHash('#workspace')
  await workspaceReady
  if(location.hash!=='#workspace'||document.querySelector('dialog[open]'))return
  const open=deskMapOpeners.get($('content').querySelector('.refdesk'))
  if(!open||!await open(intent,restore))throw Error('Map unavailable')
 }catch{
  if(!$('bot').open)await restore()
  error('Unable to load the private map. Your draft is here. Try again.')
 }finally{openingMap=false}
}
function opportunityDraft(){
 const text=$('ns-input')?.value||''
 return !document.querySelector('.ns-inputbar[data-turn-active="true"]')&&
  !/\b(sample|demo)\b/i.test(text)&&/\b(jobs?|roles?|hiring|careers?|positions?|openings?|developers?|engineers?|hackathons?|events?|competitions?|contests?|meetups?|workshops?|conferences?|fellowships?|grants?|internships?|projects?)\b/i.test(text)
}
function updatePreview(){
 const send=$('ns-send')
 if(!send||!$('ask-delivery'))return
 const busy=!!send.closest('[data-turn-active="true"]')
 const scope=privateMapDraft(),local=opportunityDraft(),blank=!$('ns-input').value.trim()
 const [via,result,detail,caption]=scope==='desk'?
  ['Workspace agent','Private workspace','Review requests here. Sharing or withdrawing an answer requires confirmation.',privateDeskCommand($('ns-input').value)?'Open workspace':'Check request']:
  scope?
  ['Workspace agent',scope==='watch'?'Schedule preview':scope==='compare'?'City comparison':'Your matches',
   scope==='watch'?'Review and confirm before any scheduled checks start.':'Only your browser and local workspace handle this request.',
   scope==='watch'?'Preview watch':scope==='compare'?'Compare cities':'Preview map']:
  local?['Local search','Opportunity shortlist','Search public listings on this site without using model tokens.','Search locally']:
  ['Chat agent','Model reply','Review your message before sending it to your configured model.','Review chat']
 $('ask-via').textContent=via
 $('ask-result').textContent=result
 $('ask-scope').textContent=detail
 const label=$('ask-delivery')
 label.dataset.route=scope?'private':local?'local':'chat'
 label.textContent=scope==='desk'?'Private workspace · No model call':scope?'Private map · No model call':local?'Local search · No model call':busy?'Chat in progress':blank?'Chat or search locally':'Chat · Review before sending'
 if(!busy){send.textContent=caption;send.title=caption}
}
async function setupExamples(){
 if(!$('ask-delivery'))return
 updatePreview()
 const bar=$('ns-send').closest('.ns-inputbar')
 new MutationObserver(updatePreview).observe(bar,{attributes:true,attributeFilter:['data-turn-active']})
 const choices=$('agent-app').querySelectorAll('[data-example]')
 const examples={event:'Find online hackathons'}
 for(const b of choices){
  b.disabled=b.dataset.example!=='event'
  b.onclick=()=>{
   const input=$('ns-input')
   input.value=examples[b.dataset.example]
   input.dispatchEvent(new Event('input',{bubbles:true}))
   input.focus({preventScroll:true})
  }
 }
 await roleData
 const places=[...new Set(publicJobs().index.map(r=>r.city).filter(Boolean))].sort()
 if(places.length>=2)examples.compare='Compare '+places[0]+' and '+places[1]
 if(places.length)examples.watch='Watch jobs in '+places[0]
 for(const b of choices){
  const key=b.dataset.example
  if(!examples[key]){b.hidden=true;continue}
  if(key!=='event')b.querySelector('span').textContent=key==='watch'?places[0]:places.slice(0,2).join(' vs ')
  b.disabled=false
 }
}
$('agent-app').addEventListener('assistant-ready',setupExamples,{once:true})
if($('ask-delivery'))setupExamples()
$('agent-app').addEventListener('input',e=>{if(e.target.id==='ns-input')updatePreview()})
const openActions=installActions({node,button,
 browse:(target,term)=>{
  const rows=publicJobs().index.filter(r=>!r.cached&&[r.company,r.role,r.city,...r.skills].join(' ').toLowerCase().includes(term.toLowerCase()))
  target.append(node('p',rows.length+' indexed roles · Showing up to 8'))
  for(const r of rows.slice(0,8)){
   const item=roleCard(r)
   item.querySelector('.job-foot').append(button('Find referrals',()=>referralsFor(r.company,r.city)))
   target.append(item)
  }
 },host:$('bot'),newHub,render:h=>referralDesk(null,h,h.snapshot),jobs:enabled=>{jobsView=enabled;if(screen==="opportunities")draw();else location.hash="opportunities"},
 read:async()=>{await roleData;return request(null,true)},publicDemo})
function routeOpportunity(e){
 if(e.isComposing||e.keyCode===229)return
 if(e.type==='click'?!e.target.closest('#ns-send'):e.target.id!=='ns-input'||e.key!=='Enter')return
 if(openActions.command($('ns-input')?.value)){
  e.preventDefault();e.stopImmediatePropagation();$('ns-input').value='';return
 }
 const privateMap=privateMapDraft()
 if(!privateMap&&!opportunityDraft())return
 e.preventDefault()
 e.stopImmediatePropagation()
 if(privateMap)askWorkspaceMap()
 else handoffToMap(true)
}
for(const type of ['keydown','click'])$('agent-app').addEventListener(type,routeOpportunity,true)
// Only a completed directory action can suggest locations. Never parse model text as a command.
function mapCityButton(city){
  const label=inCountry(city)?'Map '+city:'Switch to Worldwide and map '+city
  return button(label,async()=>{
   $('bot').close()
   if(screen!=='discover'){
    await new Promise(resolve=>{
     window.addEventListener('hashchange',resolve,{once:true})
     location.hash='discover'
    })
   }
   if(screen!=='discover')return
   if(!inCountry(city)){
    $('country').value=''
    await changeCountry()
   }
   viewCards(false)
   $('browse-kind').value=''
   $('browse-kind').onchange()
   $('city-query').value=city
   $('city-form').requestSubmit()
   $('map-work').scrollIntoView({block:'start'})
   $('scout-matches').focus({preventScroll:true})
  })
}
observeDirectory(names=>{
 const panel=$('answer-cities')
 const known=names.filter(city=>city!=='Online'&&Object.hasOwn(coordinates,city))
 panel.hidden=!known.length
 panel.replaceChildren(...known.map(city=>{
  return mapCityButton(city)
 }))
})
$('bot').addEventListener('close',clearDirectoryPreview)
$('agent-app').addEventListener('click',e=>{
 if(e.target.closest('#ns-newchat,#ns-send'))clearDirectoryPreview()
},true)
$('agent-app').addEventListener('keydown',e=>{
 if(e.target.id==='ns-input'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing)clearDirectoryPreview()
},true)
function handoffToMap(run=false){
 const input=$('ns-input')
 const draft=input?.value.trim()||''
 if(draft.length>$('brief-query').maxLength){
  input.setCustomValidity('Shorten this request to 200 characters for the map. Your chat draft is unchanged.')
  input.reportValidity()
  input.setCustomValidity('')
  return
 }
 $('bot').close()
 const start=()=>{
  openBrief(draft)
  if(run&&draft){
   if(localReady)$('brief-form').requestSubmit($('brief-local'))
   else{
    $('brief-status').textContent='Draft kept here. Local agents are unavailable. Choose Search locally when ready.'
    probeRuntime()
   }
  }
 }
 if(screen==='discover')return start()
 window.addEventListener('hashchange',()=>{
  if(screen==='discover')start()
 },{once:true})
 location.hash='discover'
}
brief.addEventListener('close',()=>{
 fullShortlist(false)
 fromMapQuery=false
 clearPreview()
 briefCity=''
 $('brief-geography').open=false
 ++briefVersion
 briefPlan=null
 clearRefinements()
 appliedBrief=''
 $('brief-query').value=''
 $('brief-results').replaceChildren()
})
$('brief-form').onreset=resetBrief
function briefBusy(busy){
 $('brief-local').disabled=busy||!localReady
 $('brief-astra').disabled=busy||!astraReady
 $('watch-save').disabled=busy||$('brief-query').value.trim()!==appliedBrief
 $('brief-query').readOnly=busy
 updateFollowControls()
}
$('brief-query').oninput=()=>{
 const changed=$('brief-query').value.trim()!==appliedBrief
 updateFollowControls()
 $('brief-status').textContent=changed?'Apply your changes before watching. Results still use the previous filters.':'Showing applied filters.'
}
$('follow-form').onsubmit=$('brief-form').onsubmit=async e=>{
 e.preventDefault()
 const follow=e.currentTarget===$('follow-form')
 if(follow&&(!briefPlan||$('follow-apply').disabled))return
 const raw=$(follow?'follow-query':'brief-query').value.trim()
 const add=follow&&/^add\s+/i.test(raw)
 const query=follow?raw.replace(/^add\s+/i,'').replace(/\s+only$/i,'').trim():raw
 if(!query)return
 const id=++briefVersion,local=e.submitter!==$('brief-astra')
 briefBusy(true)
 $('brief-status').textContent=local?'Checking skills, availability and events locally…':'Build4Real AI is reading your criteria…'
 try{
  const started=performance.now()
  const offline=(publicDemo||browserSearch)&&local?browserBrief(query,mapSkills(query,await skillTerms),categories,await cities):null
  const r=(publicDemo||browserSearch)?Response.json(offline,{status:offline?200:400}):await fetch('http://127.0.0.1:8748/'+(local?'local-shortlist':'shortlist'),{method:'POST',credentials:'omit',body:query,signal:AbortSignal.timeout(local?5500:28000)})
  if(r.status===429){if(id===briefVersion)$('brief-status').textContent=capacityNote+' Previous results kept.';return}
  if(r.status===400&&local){
   if(id===briefVersion)$('brief-status').textContent='Some criteria were unclear. Previous results kept. Try “Python in Hyderabad, projects under 2 hours, hackathons in 14 days”.'
   return
  }
  if(!r.ok)throw Error()
  const plan=await r.json()
  if(!brief.open||id!==briefVersion)return
  if(typeof plan.city!=='string'||!Array.isArray(plan.skills)||!plan.skills.every(s=>typeof s==='string')||
     ![plan.minutes,plan.days,plan.years].every(Number.isInteger)||!['online','in person','any'].includes(plan.mode)||
     (plan.kinds!==undefined&&(!Array.isArray(plan.kinds)||!plan.kinds.length||!plan.kinds.every(k=>listingKinds.includes(k))))||
     (plan.categories!==undefined&&(!Array.isArray(plan.categories)||!plan.categories.every(c=>categories.includes(c))))||
     (plan.rolesOnly!==undefined&&typeof plan.rolesOnly!=='boolean')||
     [plan.title,plan.employer].some(v=>v!==undefined&&(typeof v!=='string'||v.length>100))||
     (plan.workMode!==undefined&&!['Remote','Hybrid','On-site','Field'].includes(plan.workMode))||
     (plan.allSkills!==undefined&&typeof plan.allSkills!=='boolean')||!['',...categories].includes(plan.category))throw Error()
  if(follow){
   const next=refine(briefPlan,plan,add)
   if(!next){
    $('brief-status').textContent='This refinement conflicts with the current search. Start a new search above or remove a filter.'
    return
   }
   recordPlan()
   commitChange(next,plan.city?'':briefCity,'Refined locally. Other filters kept.')
   return
  }
  clearRefinements()
  briefPlan=plan
  logRun({name:'Map scout',status:'Completed',duration:performance.now()-started,detail:'Shortlist filters applied'})
  briefCity=''
  appliedBrief=query
  scanAgents()
  renderBrief()
  if(fromMapQuery){
   editBrief(false)
   brief.scrollTop=0
   $('scout-summary').querySelector('button').focus({preventScroll:true})
  }
  $('brief-status').textContent=(local?'Local filters applied. ':'AI filters applied locally. ')+(plan.allSkills?'Every requested skill is required. ':'')+(requestedKinds(plan).length<3?'Showing '+kindLabel(plan).toLowerCase()+'.':'Times apply to projects and dates to events.')
 }catch{
  if(id===briefVersion)$('brief-status').textContent='Could not apply this request. Previous results kept. Try a skill, city or time limit.'
 }finally{if(id===briefVersion)briefBusy(false)}
}
let feedPoll,feedBusy=false,feedState=null
async function monitorFeeds(command='status'){
 if(feedBusy)return
 clearTimeout(feedPoll)
 const toggle=$('feed-toggle')
 feedBusy=true
 toggle.disabled=true
 try{
  const res=await fetch('http://127.0.0.1:8748/feeds',{method:'POST',body:command,credentials:'omit',signal:AbortSignal.timeout(5000)})
  if(!res.ok)throw Error()
  const state=await res.json()
  const changed=feedState?.running&&!state.running
  feedState=state
  $('feed-badge').textContent=state.running?'Checking…':state.enabled?'Automatic':'Manual'
  toggle.textContent=state.enabled?'Stop automatic checks':'Enable automatic checks'
  const status={ok:'checked',limited:'recent snapshot reused',partial:'some sources unavailable',failed:'check failed'}
  const reports=Object.entries(state.results).map(([key,r])=>(key==='jobs'?'Jobs':key==='employers'?'Career pages':'Events')+' · '+status[r.state]+' · '+formatDate(r.attempt))
  if(state.running)reports.push(state.enabled?'Checking public listings…':'Finishing the current request…')
  else if(state.enabled)reports.push('Next check '+formatDate(Date.now()+state.nextCheck*1000))
  $('feed-status').textContent=reports.join(' / ')
  if(changed&&screen==='discover'){
   await updateRoles()
   await Promise.all([loadDirectory(),loadEvents()])
  }
 }catch{
  feedState=null
  toggle.textContent='Retry status'
  $('feed-badge').textContent='Unavailable'
  $('feed-status').textContent='Could not reach the local feed service.'
 }finally{
  feedBusy=false
  toggle.disabled=false
  if($('feed-monitor').open)feedPoll=setTimeout(()=>monitorFeeds(),feedState?.running?2000:30000)
 }
}
$('feed-monitor').ontoggle=()=>{if($('feed-monitor').open)monitorFeeds();else clearTimeout(feedPoll)}
$('feed-toggle').onclick=()=>monitorFeeds(!feedState?'status':feedState.enabled?'disable':'enable')


// Tab-scoped watches store the applied filters and listing identities only.
const watchKey='build4real.watches.v1',watchDialog=$('watch-results')
let watches=[],watchActive=null,watchSignature='',watchVisible=[],showAllWatched=false,watchCity=''
window.addEventListener('b4r:clear-drafts',()=>{
 watches=[]
 watchActive=null
 watchVisible=[]
 watchCity=''
 showAllWatched=false
 watchSignature=''
 watchDialog.close()
 saveWatches()
 refreshWatches()
})
function openWatch(w,all){
 watchActive=w
 showAllWatched=all
 watchCity=''
 watchDialog.rendered=''
 watchDialog.showModal()
 refreshWatches()
 watchDialog.scrollTop=0
}
function selectWatchCity(city){
 watchCity=city
 refreshWatches()
 $('watch-city').focus({preventScroll:true})
}
$('watch-city').onchange=()=>selectWatchCity($('watch-city').value)
function saveWatches(){
 try{
  if(watches.length)sessionStorage.setItem(watchKey,JSON.stringify(watches))
  else sessionStorage.removeItem(watchKey)
  return true
 }catch{return false}
}
function watchRows(w){
 const groups=runScopedAgents(w.scope)
 const lists=w.plan?shortlistRows(groups,w.plan):groups
 const unique=new Map()
 lists.forEach((rows,i)=>rows.forEach(row=>{
  const id=i+'|'+(row.id||row.url)
  unique.set(id,{id,i,row})
 }))
 return [...unique.values()]
}
function watchLabel(w){
 const s=w.scope,p=w.plan,a=s.area
 const place=s.previewArea?'Shortlist map view'+(s.city?' · '+s.city:''):a?.radius?a.place.name+' · '+a.radius+' km':a?'Map area '+a.center.lat.toFixed(2)+', '+a.center.lng.toFixed(2):s.city||s.country||'Worldwide'
 if(p?.kinds){
  const events=p.kinds.includes('events'),roles=p.kinds.includes('roles')
  return [place,kindLabel(p),p.city,roles&&employerLabel(s),roles&&p.employer,roles&&p.title,roles&&p.workMode,
   p.skills.join(p.allSkills?' and ':' or '),events&&(p.categories?.join(' or ')||p.category),events&&p.days&&p.days+' days',
   events&&p.mode!=='any'&&p.mode,p.kinds.includes('projects')&&'Projects ≤ '+Math.min(s.limit,p.minutes||10080)+' min'].filter(Boolean).join(' · ')
 }
 if(p?.rolesOnly)return [place,s.skill,employerLabel(s),p.city,p.employer,p.title,p.skills.join(p.allSkills?' and ':' or '),p.workMode,p.years>=0&&p.years+' years','Roles only'].filter(Boolean).join(' · ')
 return [...new Set([place,s.country,s.skill,employerLabel(s),p?.employer,p?.title,p?.city,p?.skills.join(p.allSkills?' and ':' or '),p?.workMode,p&&p.years>=0&&p.years+' years',
  'Projects ≤ '+Math.min(s.limit,p?.minutes||10080)+' min',s.eventType,p?.categories?.join(' or ')||p?.category,p?.days&&p.days+' days',
  !s.online||a?'Local events':p?.mode==='online'?'Online events':p?.mode==='in person'?'Local events':'Includes online events'].filter(Boolean))].join(' · ')
}
function refreshWatches(){
 const fresh=watches.filter(w=>w.expires>Date.now())
 if(fresh.length!==watches.length){watches=fresh;saveWatches()}
 if(watchActive&&!watches.includes(watchActive))watchDialog.close()
 $('watch-panel').hidden=!watches.length
 const current=watches.map(watchRows)
 const results=watches.map((w,i)=>{
  const seen=new Set(w.seen)
  return current[i].filter(m=>!seen.has(m.id))
 })
 const signature=JSON.stringify(watches.map((w,i)=>[w.expires,current[i].length,results[i].map(m=>m.id)]))
 if(watchSignature!==signature){
  watchSignature=signature
  const total=new Set(results.flat().map(r=>r.id)).size
  $('watch-status').textContent=total+' new '+(total===1?'match':'matches')
  $('watch-list').replaceChildren(...watches.map((w,i)=>{
   const item=node('div')
   const view=button('View new ('+results[i].length+')',()=>openWatch(w,false))
   view.disabled=!results[i].length
   const all=button('All matches ('+current[i].length+')',()=>openWatch(w,true))
   all.className='all-matches'
   item.append(node('span',watchLabel(w)),view,all,button('Stop watching',()=>{
    watches=watches.filter(other=>other!==w)
    saveWatches()
    refreshWatches()
   }))
   return item
  }))
 }
 if(watchDialog.open&&watchActive){
  const index=watches.indexOf(watchActive)
  const rows=showAllWatched?current[index]:results[index]
  const key=JSON.stringify([watchActive.expires,showAllWatched,watchCity,rows])
  if(watchDialog.rendered===key)return
  watchDialog.rendered=key
  const cityOf=({i,row})=>i===2?row.hub:row.city
  const counts=new Map()
  for(const match of rows){
   const city=cityOf(match)
   if(city&&city!=='Online')counts.set(city,(counts.get(city)||0)+1)
  }
  if(!counts.has(watchCity))watchCity=''
  const visible=watchCity?rows.filter(m=>cityOf(m)===watchCity):rows
  watchVisible=showAllWatched?[]:visible.map(m=>m.id)
  $('watch-title').textContent=showAllWatched?'All matches ('+rows.length+')':'New matches'
  $('watch-scope').textContent=watchLabel(watchActive)
  $('watch-expiry').textContent='Expires '+formatDate(watchActive.expires)
  $('watch-map').hidden=!showAllWatched||!counts.size
  if(!$('watch-map').hidden){
   const places=Array.from(counts,([city,count])=>({city,count,point:coordinates[city]})).sort((a,b)=>b.count-a.count||a.city.localeCompare(b.city))
   $('watch-city').replaceChildren(new Option('All locations',''),...places.map(c=>new Option(c.city+' · '+c.count,c.city)))
   $('watch-city').value=watchCity
   previewCities(places.filter(c=>c.point),watchCity,selectWatchCity,false,'watch')
  }else clearPreview()
  $('watch-items').replaceChildren(...visible.map(({i,row})=>i===0?roleCard(row):i===1?eventCard(row):projectCard(row,watchDialog)))
  $('watch-read').hidden=showAllWatched
  $('watch-read').disabled=!watchVisible.length
  if(!rows.length)$('watch-items').append(para(showAllWatched?'No current matches. This watch will keep checking until it expires.':'These listings are no longer available.'))
 }
}
$('watch-read').onclick=()=>{
 if(!watchActive)return
 watchActive.seen=[...new Set([...watchActive.seen,...watchVisible])]
 saveWatches()
 watchDialog.close()
 refreshWatches()
}
watchDialog.onclose=()=>{
 clearPreview()
 $('watch-map').hidden=true
 $('watch-city').replaceChildren()
 watchActive=null
 watchVisible=[]
 watchDialog.rendered=''
 $('watch-items').replaceChildren()
}
$('watch-save').onclick=()=>{
 const status=$('brief-status')
 refreshWatches()
 const scope=JSON.parse(JSON.stringify(briefScope()))
 if(previewArea)scope.previewArea={...previewArea}
 if(briefCity){scope.city=briefCity;scope.online=false}
 if(scope.area?.radius){
  const {lat,lon,name}=scope.area.place
  scope.area.place={lat,lon,name}
 }
 const plan=briefPlan
 if(watches.some(w=>JSON.stringify([w.scope,w.plan])===JSON.stringify([scope,plan]))){
  status.textContent='Already watching these filters.'
  return
 }
 if(watches.length>=5){status.textContent='Stop an existing watch before adding another. This tab supports five.';return}
 const watch={scope,plan,expires:Date.now()+86400000}
 watch.seen=watchRows(watch).map(m=>m.id)
 watches.push(watch)
 if(!saveWatches()){
  watches.pop()
  status.textContent='Tab storage is unavailable. Watch not saved.'
  return
 }
 status.textContent='Watching for new matches. Stop any time under Watched shortlists.'
 refreshWatches()
}
try{
 const saved=JSON.parse(sessionStorage.getItem(watchKey)||'[]')
 watches=saved.slice(0,5).filter(w=>w&&w.scope&&typeof (w.scope.employer??'')==='string'&&Array.isArray(w.seen)&&Number.isFinite(w.expires)&&
  w.expires<=Date.now()+86400000&&(!w.plan||Array.isArray(w.plan.skills)&&w.plan.skills.every(s=>typeof s==='string')))
 refreshWatches()
}catch{watches=[];saveWatches()}
setInterval(()=>{if(watches.some(w=>w.expires<=Date.now()))refreshWatches()},30000)
installShell(()=>({directory,roles:publicJobs().index,openCompany:showCompany}),viewLinks,async text=>{
 await goToHash('#home')
 if(screen==='home')showExplorer.search(text)
})
window.addEventListener('citycatalog',({detail})=>{
 if(discoverLoading)return
 const city=detail.city
 detail.jobs=publicJobs().display.filter(j=>!sampleRole(j)&&!j.cached&&j.city===city).map(j=>j.company)
 detail.events=activeEvents(()=>true).filter(e=>e.city===city).map(e=>e.name)
})
navigate()
let localReady=true,astraReady=true,probeTimer,probing=false
const modes=Array.from($('planner').options).map(option=>[option,option.textContent])
function applyRuntime(status){
 const ready=status?.agents==='ready'
 $('scout-health').textContent=ready?'Local search':status?.agents==='starting'?'Starting agents':'Map filters only'
 $('scout-health').classList.toggle('paused',!ready)
 const astra=ready&&status.configured.openai
 const message=publicDemo?'Directory search runs in this browser. Live AI tools require the full app.':!status?'Local search service unavailable. You can still explore listed cities and use map filters.':
  status.agents==='starting'?'Map search is ready. Agent tools are loading.':
  !ready?'Agent tools unavailable. City search and map filters are available.':
  !astra?'Search runs in this browser. Open Browser AI on the 3D map for local explanations.':''
 for(const el of document.querySelectorAll('.runtime-note')){
  el.hidden=!message
  el.textContent=message
 }
 for(const [option,label] of modes){
  if(option.value==='plan')continue
  const configured=ready&&status.configured[option.value==='gemini'?'gemini':'openai']
  option.disabled=!configured
  option.textContent=label+(configured?'':ready?' · Key required':status?.agents==='starting'?' · Loading':' · Unavailable')
 }
 if($('planner').selectedOptions[0]?.disabled){
  $('planner').value='plan'
  $('planner').onchange()
 }
 document.querySelector('.provider-modes')?.dispatchEvent(new Event('availability'))
 if(localReady!==ready||astraReady!==astra){
  localReady=ready
  updateFollowControls()
  astraReady=astra
  $('brief-local').disabled=!ready||$('brief-query').readOnly
  $('brief-astra').disabled=!astra||$('brief-query').readOnly
  for(const b of document.querySelectorAll('#india-ai,#try-scout,#ask-projects .primary,#ask-events .primary')){
   b.disabled=!astra
   b.title=astra?'':message
  }
 }
}
async function probeRuntime(){
 if(publicDemo||browserSearch){
  applyRuntime({agents:'ready',configured:{openai:false,gemini:false}})
  return
 }
 if(probing)return
 clearTimeout(probeTimer)
 if(document.hidden)return
 probing=true
 let status=null
 try{
  const r=await fetch('http://127.0.0.1:8748/status',{method:'POST',credentials:'omit',body:'status',signal:AbortSignal.timeout(4000)})
  if(r.ok)status=await r.json()
 }catch{}
 finally{probing=false}
 applyRuntime(status)
 probeTimer=setTimeout(probeRuntime,status?.agents==='starting'?2000:status?60000:10000)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)probeRuntime()})
probeRuntime()
mountGuides(()=>{
 const scope=screen==='discover'?agentScope():null
 const limited=scope&&(scope.country||scope.area||scope.employer||scope.skill||scope.hiringOnly||!scope.online)
 const summary=limited?guideCounts(indexedRoles(runScopedAgents({...scope,city:''})[0]),scope.city):publicJobs().counts(scope?.city)
 if(limited&&!scope.city)summary.region=mapScope()
 const hours=screen==='discover'?$('time').selectedOptions[0].textContent:''
 return {...summary,events:scope&&agentLists[1]?agentLists[1].length:activeEvents().length,hours,
  scheduled:screen==='workspace'?Object.values(data?.referrals?.schedules||{}).filter(s=>s.active).length:0,
  profile:screen==='workspace'&&!!data?.profile}
})
