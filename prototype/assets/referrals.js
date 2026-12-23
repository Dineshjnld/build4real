import {shortlistReferrals,questions,challenge,draftReply,isOpen,forSkill} from './referral-agents.js'
function el(tag,text,cls){
 const item=document.createElement(tag)
 if(text!=null)item.textContent=text
 if(cls)item.className=cls
 return item
}
function action(text,run,cls){
 const item=el('button',text,cls)
 item.type='button';item.onclick=run
 return item
}
export function opportunityModes(root,jobs,toggle,rows,card,refer,saved){
 const nav=el('div',null,'ref-modes')
 for(const [name,state] of [['Competitions & events',false],['Jobs · '+rows.length,true]]){
  const b=action(name,()=>toggle(state))
  b.setAttribute('aria-pressed',jobs===state)
  nav.append(b)
 }
 root.append(nav)
 if(!jobs)return
 const box=el('section',null,'ref-jobs'),query=el('input'),list=el('div'),count=el('small',null,'job-summary')
 count.setAttribute('role','status')
 query.type='search';query.placeholder='Search jobs by title, company, city or skill'
 query.value=saved.query||''
 query.setAttribute('aria-label',query.placeholder)
 const scout=el('div',null,'job-scout'),heading=el('div'),options=el('div',null,'scout-options')
 heading.append(el('strong','Job scout'),el('span','Pick skills to see where they appear together.'))
 const freq=new Map()
 for(const r of rows)for(const skill of new Set(r.skills))freq.set(skill,(freq.get(skill)||0)+1)
 const skills=[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a)).slice(0,7)
 const selected=new Set(saved.skills?.filter(skill=>skills.includes(skill)))
 for(const skill of skills){
  const b=action(skill,()=>{
   if(selected.has(skill))selected.delete(skill)
   else selected.add(skill)
   b.setAttribute('aria-pressed',String(selected.has(skill)))
   saved.skills=[...selected]
   limit=12;render(true)
  })
  b.setAttribute('aria-pressed',String(selected.has(skill)))
  options.append(b)
 }
 scout.append(heading,query,options)
 let limit=12
 function render(changed=false){
  const start=performance.now(),seen=new Map()
  const hits=[]
  for(const role of rows){
   if(![role.company,role.city,role.role,...role.skills].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))continue
   const matched=[...selected].filter(skill=>role.skills.includes(skill))
   if(selected.size&&!matched.length)continue
   const key=JSON.stringify([role.company,matched.length,role.id?.startsWith('curated-')])
   const order=seen.get(key)||0
   seen.set(key,order+1)
   hits.push({role,matched,order,sample:Number(!!role.id?.startsWith('curated-'))})
  }
  hits.sort((a,b)=>a.sample-b.sample||b.matched.length-a.matched.length||a.order-b.order)
  const companies=new Set(hits.map(h=>h.role.company)).size
  count.textContent=hits.length+' '+(hits.length===1?'role':'roles')+' · '+companies+' '+(companies===1?'employer':'employers')+(selected.size?' · Ranked by listed skills':'')+' · Samples last'
  if(changed&&selected.size)window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name:'Job scout',status:'Completed',duration:performance.now()-start,detail:rows.length+' roles checked · '+hits.length+' results'}}))
  list.replaceChildren()
  for(const {role,matched} of hits.slice(0,limit)){
   const row=card(role)
   if(selected.size){
    const fit=el('div',matched.length+'/'+selected.size+' listed · '+matched.join(', '),'job-fit')
    const missing=[...selected].filter(skill=>!matched.includes(skill))
    row.querySelector('.job-id').after(fit)
    const facts=row.querySelector('dl')
    facts.prepend(el('dt','Not mentioned'),el('dd',missing.join(', ')||'All selected skills appear'))
   }
   row.querySelector('.job-foot').append(action('Explore referrals',()=>refer(role.company,role.city)))
   list.append(row)
  }
  if(!hits.length)list.append(el('p','No matches. Try a different skill or city.'))
  if(hits.length>limit)list.append(action('Show more jobs',()=>{limit+=12;render()}))
 }
 query.oninput=()=>{saved.query=query.value;limit=12;render(true)}
 box.append(scout,count,list);root.append(box);render()
}
const stamp=value=>value?new Date(value).toLocaleString():null
export function referralBoard(root,data,publicDemo,scope,clear,openDesk,map){
 const {offers=[],threads=[],memory,restricted}=data.referrals||{}
 const inScope=o=>!scope||o?.job.split(' · ')[0].toLowerCase()===scope.company.toLowerCase()&&o.job.endsWith(' · '+scope.city)
 const cases=threads.map(t=>({t,o:offers.find(o=>o.id===t.offer)})).filter(row=>inScope(row.o))
 const matched=restricted?[]:shortlistReferrals(offers,threads,memory).filter(inScope)
 const board=el('section',null,'ref-board')
 const bar=el('div',null,'ref-bar'),body=el('div'),menu=el('select')
 const demo=el('div'),modes=el('nav',null,'ref-modes')
 const normal=action('Practice rules',()=>switchDemo(false))
 const network=action('Demo network · 20 agents',()=>switchDemo(true))
 modes.append(normal,network)
 root.append(modes,board,demo);board.append(bar,body)
 function switchDemo(enabled){
  board.hidden=enabled;demo.hidden=!enabled
  normal.setAttribute('aria-pressed',String(!enabled))
  network.setAttribute('aria-pressed',String(enabled))
  if(enabled)import('./referral-demo.js').then(m=>m.mountDemo(demo,el,action)).catch(()=>demo.textContent='Could not load the demo. Select Demo network to retry.')
 }
 switchDemo(!scope&&new URLSearchParams(location.search).get('demo')==='agents')
 const sample=publicDemo||!cases.length
 let index=0
 if(scope){
  const note=el('div',null,'ref-scope')
  note.append(el('strong',scope.company+' · '+scope.city),action('Map ↗',()=>map(scope.city)),action('Clear filter',clear))
  board.prepend(note)
 }
 bar.append(el('strong',sample?'Practice exchange':'Member requests'))
 if(cases.length){
  cases.forEach(({t,o},i)=>menu.add(new Option((t.provider?'Incoming':'Outgoing')+' · '+(o?.job||'Unavailable listing'),String(i))))
  menu.setAttribute('aria-label','Referral request')
  menu.onchange=()=>{index=Number(menu.value);render()}
  bar.append(menu)
 }
 if(!publicDemo)bar.append(action('Matches · '+matched.length,()=>openDesk('Matches')),action('Open inbox · '+threads.length,()=>openDesk('Inbox'),'primary'))
 else bar.append(el('span','Simulation only · No messages sent'))
 if(!publicDemo&&!cases.length)board.insertBefore(el('p',matched.length?'Eligible offers are ready in Matches. Review one to start a request.':'Your inbox is empty. Add your skills in Workspace or try the 20-agent demo.'),body)
 if(!publicDemo&&matched.length){
  const details=el('details',null,'ref-eligible')
  details.append(el('summary',matched.length+' eligible offers · Review skill and experience checks'))
  details.open=!cases.length
  for(const offer of matched){
   const row=el('div'),entry=forSkill(memory,offer.skill)
   row.append(el('strong',offer.job),el('p',offer.skill+' · '+entry.years+' years reported · Requires '+offer.minimum+(offer.maximum!=null?'–'+offer.maximum:'+')+' years · '+(offer.topic?'Screening required':'No screening question')))
   details.append(row)
  }
  details.append(action('Review and request in Workspace',()=>openDesk('Matches'),'primary'))
  board.insertBefore(details,bar)
 }
 let years=3,skill='Python',willing=true,note=true,share=false,candidate=false,referrer=false,declined=false
 let history=[]
 function reset(){
  history=[];share=candidate=referrer=declined=false
  render()
 }
 async function run(){
  const start=performance.now()
  const o={id:1,job:'Fieldnote · Platform engineer · Hyderabad',skill:'Python',minimum:2,maximum:5,topic:'testing'}
  const m={skill,years,interest:'Platform engineer'}
  const valid=shortlistReferrals([o],[],m).length>0
  const log=(actor,msg)=>history.push([actor,msg,'+'+(performance.now()-start).toFixed(1)+' ms'])
  log('Candidate agent',skill+' · '+years+' years · Interested in platform engineering')
  if(!valid){log('Eligibility check','Stopped before contact. Requires Python and 2–5 years.');render();return}
  if(!willing){log('Referrer policy','Requests paused. No profile shared.');render();return}
  log('Candidate → Referrer','Request screening for the platform engineer role. Python experience fits the offer.')
  const task=challenge(o,{id:1,offer:o.id})
  log('Referrer → Candidate',task.question)
  const reply=await draftReply(task,1,async()=>note?{testing:'I wrote regression tests for duplicate sensor readings in Fieldnote.'}:{})
  log('Private draft',reply?.answer||'No saved project answer. Stopped without inventing a reply.')
  render()
 }
 function render(){
  body.replaceChildren()
  const {t,o}=cases[index]||{}
  const title=sample?'Fieldnote · Platform engineer · Hyderabad':o?.job||'Unavailable listing'
  const log=sample?[...history]:[]
  const eligible=sample?history.length>=4:!t.removed&&t.eligible!==false&&isOpen(o)
  const left=sample?candidate:t.provider?t.theirs:t.mine
  const right=sample?referrer:t.provider?t.mine:t.theirs
  const connected=sample?left&&right:!!(left&&right&&t.peer)
  const answered=sample?share:!o?.topic||!!t.decision
  if(!sample){
   log.push(['Candidate → Referrer',t.removed?'Project withdrawn.':(o?.skill||'Skill unavailable')+' · '+t.years+' years reported',stamp(t.created)])
   if(o?.topic)log.push(['Referrer → Candidate',questions[o.topic],stamp(t.created)])
   if(t.decision)log.push(['Candidate → Referrer',!t.removed&&t.decision==='share'?t.evidence:'Answer skipped or withdrawn',stamp(t.answeredAt)])
   if(!eligible)log.push(['Policy','Listing, project or eligibility changed. Review in Inbox.'])
   if(left)log.push(['Candidate','Introduction approved'])
   if(right)log.push(['Referrer','Introduction approved'])
  }
  if(connected)log.push(['Consent check',sample?'Both practice approvals received. No contact details released.':'Both members approved. Open Inbox to chat.'])
  const stage=connected?'Connected':declined?'Declined':!log.length?'Ready to run':!eligible?'Stopped':!answered?'Screening':'Human review'
  const scene=el('div',null,'ref-scene'),head=el('div'),canvas=el('canvas')
  canvas.setAttribute('aria-hidden','true')
  head.append(el('strong',title),el('span',stage))
  const path=el('div',null,'ref-path')
  for(const [who,status] of [['Candidate agent',left?'Approved':'Applicant'],['Consent gate',Number(!!left)+Number(!!right)+' / 2 approvals'],['Referrer agent',right?'Approved':'Employee']]){
   const node=el('div')
   node.append(el('strong',who),el('span',status));path.append(node)
  }
  scene.dataset.state=stage
  const circuit=el('div',null,'ref-circuit')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 900 112')
  svg.setAttribute('preserveAspectRatio','none')
  svg.setAttribute('aria-hidden','true')
  for(const offset of [-29,0,29]){
   const wire=document.createElementNS(svg.namespaceURI,'path')
   wire.setAttribute('d','M150 56 C270 56 280 '+(56+offset)+' 337 '+(56+offset)+' S390 56 450 56 S510 '+(56-offset)+' 563 '+(56-offset)+' S630 56 750 56')
   wire.setAttribute('fill','none')
   wire.setAttribute('stroke',connected?'#39ecaa':offset?'#889ffd':'#bfedff')
   wire.setAttribute('opacity',offset?'.43':'.8')
   if(!eligible)wire.setAttribute('stroke-dasharray','4 6')
   svg.append(wire)
  }
  circuit.append(svg,canvas)
  const next=connected?(sample?'Practice complete. Both people approved the introduction.':'Open Inbox to start the conversation.'):declined?'The introduction is closed.':!log.length?'Run screening to check the match before sharing project evidence.':!eligible?(sample?history.at(-1)[1]:'Check the listing and eligibility in Inbox.'):!answered?(sample?(note?'Review the private draft before sharing it with the referrer.':'Add a saved testing note to continue.'):'The candidate needs to respond to the screening question.'):left?'Waiting for the referrer to approve.':right?'Waiting for the candidate to approve.':'Both people must approve before they can chat.'
  const hint=el('div',next,'ref-next')
  hint.setAttribute('role','status')
  scene.append(head,circuit,path,hint)
  body.append(scene)
  import('./ref-scene.js').then(m=>m.paint(canvas,sample&&eligible&&!declined&&!connected&&note,connected)).catch(()=>canvas.hidden=true)
  const columns=el('div',null,'ref-columns'),trace=el('section'),policy=el('section')
  columns.append(trace,policy);body.append(columns)
  trace.append(el('h3',sample?'Exchange log':'Request history'),el('small',sample?'Browser rules · 0 model calls · Fictional records':'Current records · Only recorded timestamps are shown'))
  const feed=el('ol')
  feed.setAttribute('aria-live','polite')
  log.forEach(([actor,message,time])=>{
   const row=el('li')
   if(time)row.append(el('small',time))
   row.append(el('strong',actor),el('p',message));feed.append(row)
  })
  if(!log.length)for(const [actor,description] of [
   ['01   Candidate agent','Compare skills and experience with the offer before sharing anything.'],
   ['02   Referrer agent','Check availability and ask for testing evidence from a saved project.'],
   ['03   Human review','Review the draft, then collect both approvals before opening a conversation.']
  ]){
   const step=el('li')
   step.append(el('strong',actor),el('p',description))
   feed.append(step)
  }
  trace.append(feed)
  if(sample){
   policy.append(el('h3','Screening rules'),el('small','Fictional offer · Python · 2–5 years'))
   if(scope)policy.append(el('p','No member exchange to display for '+scope.company+'. Practice uses Fieldnote.'))
   function control(label,values,value,change){
    const l=el('label',label),sel=el('select')
    for(const option of values)sel.add(new Option(option,option))
    sel.setAttribute('aria-label',label);sel.value=value;sel.onchange=()=>{change(sel.value);reset()}
    l.append(sel);policy.append(l)
   }
   control('Skill',['Python','Rust','React'],skill,x=>skill=x)
   control('Years of experience',[0,1,2,3,4,5,6,7],years,x=>years=+x)
   control('Referrer availability',['Accepting','Paused'],willing?'Accepting':'Paused',x=>willing=x==='Accepting')
   control('Testing evidence',['Saved note','Missing'],note?'Saved note':'Missing',x=>note=x==='Saved note')
   const step=(label,fn)=>policy.append(action(label,async()=>{
    const start=performance.now()
    await fn()
    const stopped=label==='Run screening'&&(history.length<4||!note)
    window.dispatchEvent(new CustomEvent('b4r:telemetry',{detail:{name:'Practice · '+label,status:stopped?'Stopped':'Completed',duration:performance.now()-start,detail:stopped?'Screening blocked':'Local referral simulation'}}))
   },'primary'))
   if(!history.length)step('Run screening',run)
   else{
    if(eligible&&note&&!declined&&!connected){
     if(!share)step('Share sample answer',()=>{share=true;history.push(['Candidate → Referrer',history[3][1]]);render()})
     else for(const side of ['Candidate','Referrer']){
      if(side==='Candidate'?left:right)continue
      step(side+' approves',()=>{if(side==='Candidate')candidate=true;else referrer=true;history.push([side,'Introduction approved']);render()})
     }
     policy.append(action('Decline',()=>{declined=true;history.push(['Human review','Declined. Introduction closed.']);render()}))
    }
    policy.append(action('Reset practice',reset))
   }
  }else{
   policy.append(el('h3','Eligibility & consent'))
   for(const [k,v] of [['Skill',o?.skill],['Reported years',t.removed?'Withdrawn':t.years],['Required years',o?o.minimum+'–'+(o.maximum??'no maximum'):null],['Eligibility',eligible?'Eligible':'Recheck required'],['Listing',isOpen(o)?'Open':'Unavailable'],['Screening',answered?'Resolved':'Needs answer'],['Candidate',left?'Approved':'Pending'],['Referrer',right?'Approved':'Pending']]){
    const row=el('label',k);row.append(el('strong',v??'Unknown'));policy.append(row)
   }
   policy.append(action('Review in Inbox',()=>openDesk('Inbox'),'primary'))
   if(o?.job.split(' · ')[2])policy.append(action('View city on map',()=>map(o.job.split(' · ')[2])))
  }
 }
 render()
}
