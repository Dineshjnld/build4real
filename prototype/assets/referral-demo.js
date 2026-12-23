import {runExchange} from './referral-stream.js'
// Fictional fixtures only. Never read a member session, privateFields or provider credentials.
import {shortlistReferrals,challenge,draftReply} from './referral-agents.js'
const seekers=[
 ['Ananya Rao','Python',3,'Backend engineer','FloodWatch','testing','I replayed 400 river readings and tested duplicate alerts with pytest.'],
 ['Kiran Das','React',2,'Frontend engineer','BusLens','ownership','I built the route picker, keyboard navigation and accessible stop announcements.'],
 ['Meera Shah','SQL',4,'Data analyst','Stockroom','debugging','I traced double-counted orders to a join and aggregated line items before joining.'],
 ['Nikhil Roy','Go',5,'Platform engineer','Queuebird','testing','I killed workers during load tests and verified every retried job ran only once.'],
 ['Sana Ali','Kotlin',2,'Android engineer','ClinicPass','debugging','I reproduced lost offline appointments and added transactional retries in Room.'],
 ['Teja Reddy','Java',3,'Service engineer','Paytrail','ownership','I implemented the ledger reconciliation service and its audit export.'],
 ['Divya Nair','Figma',1,'Product designer','Signpost','testing','I observed five volunteers booking an appointment and retested the revised date picker.'],
 ['Rohit Jain','Rust',4,'Systems engineer','Logmill','debugging','I found a growing buffer in the parser and capped it with a bounded channel.'],
 ['Isha Sen','TypeScript',2,'Full stack engineer','Seedbank','ownership','I wrote the inventory API and the seed exchange dashboard.'],
 ['Arjun Kumar','Swift',3,'iOS engineer','TrailNotes','ownership','I built the offline trail editor.']
].map(([name,skill,years,interest,project,key,value])=>({name,skill,years,interest,project,notes:{[key]:value}}))
const employees=[
 ['Veda Prasad','Loopfern','Vijayawada','Frontend engineer','React',1,3,'ownership'],
 ['Aditya Bose','Cloudloom','Hyderabad','Platform engineer','Go',4,7,'testing'],
 ['Priya Dev','Rainstack','Hyderabad','Backend engineer','Python',2,5,'testing'],
 ['Neha Kapoor','Ledgerlane','Pune','Service engineer','Java',3,6,'ownership'],
 ['Vikram Rao','Stockmint','Visakhapatnam','Data analyst','SQL',2,5,'debugging'],
 ['Latha Devi','Pathsignal','Tirupati','Product designer','Figma',0,2,'testing'],
 ['Harish Sen','Carewoven','Guntur','Android engineer','Kotlin',1,4,'debugging'],
 ['Riya Menon','Northpetal','Bengaluru','iOS engineer','Swift',2,4,'testing'],
 ['Pranav Iyer','Oakbyte','Chennai','Systems engineer','Rust',3,6,'debugging'],
 ['Asha Varma','Sproutdesk','Warangal','Full stack engineer','TypeScript',2,4,'ownership']
].map(([name,company,city,role,skill,minimum,maximum,topic],i)=>({name,company,city,role,skill,minimum,maximum,topic,id:i+1,job:[company,role,city].join(' · ')}))

// Each recipient sees only the request and its own offer. Drafts stay on the seeker side.
function receive(offer,request){
 if(!offer.available)return 'Requests paused'
 if(request.skill!==offer.skill||request.years<offer.minimum||request.years>offer.maximum)return 'Outside criteria'
 return challenge(offer,request)
}
export async function exchange(seeker,offers){
 const offer=shortlistReferrals(offers,[],seeker)[0]
 const row={seeker,offer,messages:[],chat:[],state:'No match'}
 if(!offer)return row
 const request={id:seeker.name,offer:offer.id,skill:seeker.skill,years:seeker.years}
 const task=receive({...offer,available:offer.available!==false},request)
 if(typeof task==='string')return {...row,state:task}
 const first=seeker.name.split(' ')[0]
 const question={
  testing:'How did you test '+seeker.project+'? A specific case would help me review the work.',
  ownership:'Which part of '+seeker.project+' did you build yourself?',
  debugging:'Can you describe one bug you found in '+seeker.project+' and how you fixed it?'
 }[task.topic]
 row.messages.push([seeker.name,'Hi '+offer.name.split(' ')[0]+', I’m checking the '+offer.role+' role in '+offer.city+' for '+first+'. They used '+request.skill+' on '+seeker.project+' and have '+request.years+(request.years===1?' year':' years')+' of experience. Are you accepting referrals?',Date.now()],
 [offer.name,'Yes, the role is open at '+offer.company+'. '+question,Date.now()])
 const draft=await draftReply(task,1,async(_,topic)=>({[topic]:seeker.notes[topic]}))
 row.answer=draft?.answer
 row.state=row.answer?'Review draft':'Missing evidence'
 return row
}
export function sampleIntroduction(i){
 return exchange(seekers[i],employees)
}
let records=[],selected=0,pending
function metric(name,status='Completed'){
 window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name:'Demo · '+name,status,detail:'Fictional referral network'}}))
}
async function run(){
 const start=performance.now()
 let next
 await runExchange(async step=>{
  const choices=new Map()
  await step('Match profiles',()=>{
   for(const seeker of seekers)choices.set(seeker,shortlistReferrals(employees,[],seeker))
   return {matches:[...choices.values()].filter(a=>a.length).length}
  })
  await step('Screen candidates',async()=>{
   next=await Promise.all(seekers.map(s=>exchange(s,choices.get(s))))
   return {drafts:next.filter(row=>row.answer).length,conversations:next.length}
  })
 })
 records=next
 window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name:'Demo · Referral matching',status:'Completed',detail:'100 offer checks · 10 conversations',duration:performance.now()-start}}))
}
export async function mountDemo(host,el,action){
 host.textContent='Matching 10 seekers against 10 offers…'
 if(!records.length)await (pending??=run())
 if(!host.isConnected)return
 const shell=el('section',null,'pair-demo'),rail=el('div',null,'pair-list'),pane=el('div',null,'pair-pane'),head=el('div',null,'pair-head')
 const title=el('div')
 title.append(el('strong','Referral network'),el('small','10 seekers · 10 employees · Fictional profiles and companies'))
 const stats=el('span')
 const restart=action('Restart demo',async()=>{
  if(records.some(r=>r.closed||r.shared)&&!confirm('Reset all demo replies and decisions?'))return
  restart.disabled=true
  await run();restart.disabled=false;render()
 })
 head.append(title,stats,restart)
 const picker=el('select',null,'pair-picker')
 picker.setAttribute('aria-label','Choose demo conversation')
 picker.onchange=()=>{selected=Number(picker.value);render()}
 shell.append(head,picker,rail,pane)
 host.replaceChildren(shell)
 function render(){
  const current=records[selected]
  stats.textContent=records.reduce((n,r)=>n+r.messages.length+r.chat.length,0)+' messages · '+records.filter(r=>r.connected).length+' introductions'
  rail.replaceChildren();picker.replaceChildren()
  records.forEach((r,i)=>{
   const b=action('',()=>{selected=i;render();rail.children[i].focus({preventScroll:true})})
   b.setAttribute('aria-pressed',String(i===selected))
   const label=el('div')
   label.append(el('strong',r.seeker.name+' → '+r.offer.name),el('small',r.offer.company+' · '+r.state))
   b.append(el('span',r.seeker.name.split(' ').map(w=>w[0]).join(''),'pair-initial'),label)
   rail.append(b)
   picker.add(new Option((i+1)+' · '+r.seeker.name+' → '+r.offer.name,String(i),false,i===selected))
  })
  const {seeker:s,offer:o}=current
  const profiles=el('div',null,'pair-profiles')
  for(const [side,name,project,meta] of [
   ['Seeker agent',s.name,s.project,s.skill+' · '+s.years+' years'],
   ['Referrer agent',o.name,o.company+' · '+o.city,o.skill+' · '+o.minimum+'–'+o.maximum+' years · Accepting']
  ]){
   const p=el('div')
   p.append(el('small',side),el('strong',name),el('span',project),el('span',meta))
   profiles.append(p)
  }
  const why=el('details',null,'pair-why')
  why.append(el('summary','Why this match?'),el('p',s.interest+' matches the opening. '+s.years+' years with '+s.skill+' falls within the '+o.minimum+'–'+o.maximum+' year range. '+o.name+' accepts requests and asks about '+o.topic+'.'))
  const thread=el('div',null,'pair-thread')
  thread.setAttribute('aria-live','polite')
  for(const [sender,text,time] of current.messages){
   const bubble=el('div',null,sender===s.name?'from-seeker':'from-employee')
   bubble.append(el('small',sender+' · Agent · '+new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})),el('div',text));thread.append(bubble)
  }
  const review=el('div',null,'pair-review')
  const decide=(label,fn)=>review.append(action(label,()=>{fn();metric(label);render()},'primary'))
  if(current.closed)review.append(el('strong','Declined · Conversation closed'))
  else if(!current.answer)review.append(el('strong','No saved '+o.topic+' evidence'),el('p','The seeker agent stopped here. It cannot invent a project answer.'))
  else if(!current.shared){
   review.append(el('strong','Private draft · '+s.project),el('p',current.answer))
   review.append(el('small','Source · '+o.topic+' note from '+s.project+'. Only this answer will be shared with '+o.name+'.'))
   decide('Share demo answer',()=>{
    current.shared=true;current.state='Awaiting approvals'
    current.messages.push([s.name,current.answer,Date.now()],[o.name,'I’ve added that example to the request for '+o.name.split(' ')[0]+'. They’ll review it before you can message each other.',Date.now()])
   })
  }else{
   review.append(el('strong',current.connected?'Introduced · Demo complete':'Human review'),el('p','Seeker '+(current.seekerOK?'approved':'pending')+' · Referrer '+(current.referrerOK?'approved':'pending')))
   for(const [key,label] of [['seekerOK','Approve as seeker'],['referrerOK','Approve as referrer']]){
    if(!current[key])decide(label,()=>{
     current[key]=true
     current.state=current.seekerOK?'Waiting for referrer':'Waiting for seeker'
     if(current.seekerOK&&current.referrerOK){current.connected=true;current.state='Introduced'}
    })
   }
  }
  if(!current.closed&&!current.connected)review.append(action('Decline demo',()=>{current.closed=true;current.state='Declined';metric('Decline','Declined');render()}))
  if(current.connected){
   const compose=el('form',null,'pair-compose'),person=el('select'),message=el('input'),send=el('button','Send in demo','primary')
   person.setAttribute('aria-label','Write as')
   for(const name of [s.name,o.name])person.add(new Option(name,name))
   person.value=current.nextSender||s.name
   message.placeholder='Write a message about the role'
   message.setAttribute('aria-label','Demo message');message.maxLength=500;message.required=true
   review.append(el('strong','Inbox unlocked · No application submitted'))
   for(const entry of current.chat){
    const bubble=el('div',null,'demo-note')
    bubble.append(el('small',entry.name+' · '+entry.time),el('div',entry.body))
    review.append(bubble)
   }
   compose.append(person,message,send)
   compose.onsubmit=e=>{
    e.preventDefault()
    if(!message.value.trim())return
    current.chat.push({name:person.value,body:message.value.trim(),time:new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})})
    current.nextSender=person.value===s.name?o.name:s.name
    render();pane.querySelector('.pair-compose input').focus()
   }
   review.append(compose)
  }
  pane.replaceChildren(profiles,el('h3',o.role+' · '+o.city),why,thread,review,el('small','Simulation · You play both people. Messages stay in this tab until you reload or reset.'))
 }
 render()
}
