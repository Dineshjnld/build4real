export function nextTurn(state,limit){
 if(!state.ready||state.decision!=null)return {}
 if(!state.host&&state.bid==null)return {hours:Math.min(24,limit)}
 if(state.host&&state.bid!=null&&state.counter==null)return {hours:Math.max(state.bid,limit),bid:state.bid}
 if(!state.host&&state.counter!=null)return {counter:state.counter,accept:state.counter<=limit}
 return {}
}

// The application and evidence are separate, reviewed operations. Peer
// messages contain only enumerated terms and the review window.
export function negotiate(state,limit,item,policy,now=Date.now()){
 const turn=nextTurn(state,limit)
 const team=item.kind==='team'
 if(turn.hours&&!state.host){
  return {...turn,term:team?(state.independent&&policy!=='pair'?'owner':'pair'):'introduction'}
 }
 if(turn.hours&&state.host){
  let term=state.proposal
  if(team){
   if(policy==='pair')term='pair'
   if(policy==='owner'&&term!=='owner')term='decline'
  }else if(state.topic)term='screening'
  if(policy==='decline')term='decline'
  return {...turn,proposal:state.proposal,term}
 }
 if('accept' in turn){
  const end=Date.parse(item.deadline?.length===10?item.deadline+'T23:59:59Z':item.deadline)
  const fits=!team||(!Number.isFinite(end)||now+state.counter*3600000<=end)&&item.minutes<=state.counter*60
  const compatible=team?state.response==='pair'&&policy!=='owner'||
   state.response==='owner'&&state.independent&&policy!=='pair':
   state.response==='introduction'||state.response==='screening'&&policy!=='direct'
  return {...turn,response:state.response,accept:Boolean(turn.accept&&compatible&&fits)}
 }
 return turn
}
function describe(term,s){
 return ({owner:s.skill+' task owner',pair:s.skill+' pair contributor',
  screening:'Referral screening · '+s.topic,introduction:'Referral introduction',decline:'Declined'})[term]
}

export function installMeetings(){
 const tour=document.getElementById('city-tour')
 const card=document.createElement('section')
 card.id='agent-meeting'
 card.hidden=true
 card.innerHTML='<strong></strong><div class="meet-progress"></div><p></p><select aria-label="Review window"></select><button>Allow negotiation</button><button>Close</button>'
 tour.append(card)
 const [title,progress,summary,select,allow,cancel]=card.children
 const policy=document.createElement('select')
 policy.ariaLabel='Negotiation policy'
 const terms=document.createElement('p')
 const proceed=document.createElement('button')
 summary.before(terms)
 select.before(policy)
 cancel.before(proceed)
 proceed.onclick=async()=>{
  if(!focus||focus.host||!status?.decision||proceed.disabled)return
  proceed.disabled=true
  clearTimeout(timer)
  try{await focus.proceed({role:status.response,hours:status.counter},proceed)}
  catch{summary.textContent='Could not verify your details. Reopen My matches.'}
  finally{proceed.disabled=false}
 }
 for(const n of [12,24,48,72])select.add(new Option(n+' hours',n))
 let focus,session,limit,timer,arrived=false,known=[],status
 function signal(detail){window.dispatchEvent(new CustomEvent('cityvisit',{detail}))}
 function close(){
  clearTimeout(timer)
  if(session)send({leave:true},session,focus).catch(()=>{})
  session=null;focus=null;arrived=false;status=null
  card.hidden=true
  signal(null)
 }
 function visit(item){
  close()
  focus=item
  card.hidden=false
  title.textContent=item.label
  progress.textContent='Looking for a mapped street…'
  const team=item.kind==='team'
  terms.textContent=item.kind==='job'?'':team?
   item.skill+' · '+item.task+' · '+item.minutes+' min. Confirm organizer eligibility separately.':
   item.skill+' · '+item.minimum+(item.maximum==null?'+':'–'+item.maximum)+' years'+(item.topic?' · Screening on '+item.topic:'')
  policy.replaceChildren()
  const choices=team?[['Flexible role','flex'],['Pair only','pair'],['Task owner only · 1+ year','owner']]:
   item.host?[[item.topic?'Require screening':'Review introductions','review']]:
   [['Allow screening','screen'],['Direct introduction only','direct']]
  for(const [text,value] of choices)policy.add(new Option(text,value))
  policy.disabled=false;policy.hidden=item.kind==='job';proceed.hidden=true
  summary.textContent=item.kind==='job'?'Listing visit only. No provider agent is connected.':
   (item.host?'Earliest review you can offer':'Longest you can wait for a review')+
   '. Exchange skill fit, role and review terms with one agent. Project details and identity stay private until separate approval.'
  select.value=item.host?'48':'72'
  select.hidden=allow.hidden=item.kind==='job'
  select.disabled=false
  const {proceed:unused,...marker}=item
  signal(marker)
 }
 function send(fields,token,item){
  return fetch('/api/meeting',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({kind:item.kind,id:item.id,session:token,confirm:true,arrived,...fields}),
   keepalive:!!fields.leave,signal:AbortSignal.timeout(7000)})
 }
 async function tick(token){
  if(token!==session)return
  try{
   const response=await send(status?negotiate(status,limit,focus,policy.value):{},token,focus)
   if(session!==token)return
   if(!response.ok)throw Error()
   const state=await response.json()
   if(session!==token)return
   status=state
   const lines=[]
   if(!state.present)lines.push('Waiting for the other agent to opt in.')
   else if(!state.ready)lines.push('Agent connected · Waiting for arrival')
   if(state.bid!=null)lines.push('Applicant proposed '+describe(state.proposal,state)+' within '+state.bid+' h')
   if(state.counter!=null)lines.push((state.host?'Your agent':'Host')+(state.counter===state.bid&&state.response===state.proposal?' accepted ':' countered with ')+state.counter+' h · '+describe(state.response,state))
   if(state.decision!=null){
    lines.push(state.decision?'Agreed in principle · '+describe(state.response,state)+' within '+state.counter+' h. '+(state.host?'Waiting for an approved request.':'Review before sharing.'):'No agreement on role, screening or timing.')
    proceed.hidden=state.host||!state.decision
    proceed.textContent=focus.kind==='team'?'Review role application':'Review referral request'
   }
   summary.replaceChildren()
   for(const text of lines){
    const step=document.createElement('span')
    step.className='negotiation-step'
    step.textContent=text
    summary.append(step)
   }
   const turn=state.decision!=null?(state.decision?'Terms agreed':'No agreement'):state.counter?'Reviewing terms':state.bid?'Proposal sent':'Checking fit'
   window.dispatchEvent(new CustomEvent('citypeer',{detail:{present:state.present,ready:state.ready,host:state.host,turn}}))
   if(state.decision!=null){
    timer=setTimeout(()=>{if(session===token)close()},60000)
    return
   }
   timer=setTimeout(()=>tick(token),1500)
  }catch{
   if(session!==token)return
   summary.textContent='Session unavailable or occupied. Close and retry after checking the listing.'
   session=null
   window.dispatchEvent(new CustomEvent('citypeer',{detail:{present:false}}))
  }
 }
 allow.onclick=()=>{
  if(!focus||session||focus.kind==='job')return
  limit=Number(select.value)
  select.disabled=policy.disabled=true;allow.hidden=true
  session=crypto.randomUUID()
  tick(session)
 }
 cancel.onclick=close
 window.addEventListener('cityarrival',({detail})=>{
  if(!focus||focus.id!==detail.id)return
  arrived=detail.arrived
  if(detail.office){
   progress.textContent=arrived?'Street arrival · '+detail.gap+' m to '+detail.office:'Walking · '+detail.metres+' m to street near '+detail.office
   return
  }
  progress.textContent=arrived?'At virtual meeting point · '+detail.city:'Walking · '+detail.metres+' m to virtual meeting point'
 })
 window.addEventListener('citycancel',close)
 window.addEventListener('cityready',signalQueue)
 window.addEventListener('pagehide',close)
 function button(item){
  const b=document.createElement('button')
  b.textContent=item.host?'Host agent meeting':item.kind==='job'?'Visit on map':'Meet on map'
  b.onclick=()=>{document.getElementById('city-results').hidden=true;document.getElementById('city-picks').setAttribute('aria-expanded','false');visit(item)}
  return b
 }
 return {close,button,negotiateFirst(item){
  visit(item)
  allow.click()
 },update(items){
  if(focus&&!items.some(i=>i.id===focus.id))close()
  known=items
  signalQueue()
 }}
 function signalQueue(){
  window.dispatchEvent(new CustomEvent('cityqueue',{detail:known.filter(i=>!i.host).map(({id,label,city})=>({id,label,city}))}))
 }
}
