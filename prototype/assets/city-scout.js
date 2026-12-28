import {installMeetings} from './city-meetings.js'
import {jobPicks,shortlistReferrals,skillSet,toolEnabled,forSkill} from './referral-agents.js'

const norm=s=>String(s||'').toLowerCase().trim()
export function scanOpportunities(state,roles,events){
 const {memory,offers=[],threads=[],restricted}=state.referrals||{}
 const jobs=jobPicks(roles.filter(r=>!r.cached&&r.years),memory)
 const matches=restricted?[]:shortlistReferrals(offers,threads,memory).filter(o=>o.available===true)
 const skills=skillSet(memory).map(s=>norm(s.skill))
 const interests=[...skills,norm(memory?.interest)].filter(Boolean)
 const teams=state.projects.filter(p=>!p.mine&&p.stage==='open'&&!p.requests.length&&skills.includes(norm(p.skill)))
 const contests=events.map(event=>{
  const title=norm(event.name)
  const text=[title,...(event.themes||[])].map(norm).join(' ')
  const reasons=interests.filter(term=>text.includes(term))
  const team=teams.find(p=>title.length>=5&&norm(p.name+' '+p.brief).includes(title))
  return {event,reasons,team}
 }).sort((a,b)=>Number(!!b.team)-Number(!!a.team)||b.reasons.length-a.reasons.length)
 return {jobs,matches,contests}
}

export function installScout({read,roles,events,review,apply,group,team,demo}){
 const meetings=installMeetings()
 const toggle=document.getElementById('city-picks'),panel=document.getElementById('city-results')
 const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
 const action=(label,run)=>Object.assign(el('button',label),{type:'button',onclick:run})
 const link=(label,href)=>Object.assign(el('a',label),{href})
 let generation=0,stream,timer,category='Referrals',previous='',busy=false,dirty=false
 function stop(){
  meetings.close();meetings.update([])
  generation++
  stream?.close();stream=null;clearInterval(timer)
  panel.hidden=true;panel.replaceChildren();previous=''
  toggle.textContent='My matches';toggle.setAttribute('aria-expanded','false')
 }
 function paint(state){
  const m=state.referrals?.memory
  const {jobs,matches,contests}=scanOpportunities(state,roles(),events())
  const ranked=contests.filter(c=>c.reasons.length||c.team)
  const count=matches.length+jobs.length+ranked.length
  const threads=(state.referrals?.threads||[]).filter(t=>!t.removed)
  const referral=o=>({
   kind:'referral',id:o.id,host:o.mine,label:o.job,city:o.job.split(' · ').at(-1),
   skill:o.skill,minimum:o.minimum,maximum:o.maximum,topic:o.topic,
   proceed:(_,btn)=>review(m,forSkill(m,o.skill),o,btn)
  })
  const job=r=>({kind:'job',id:r.id,label:r.company+' · '+r.role,city:r.city})
  const project=(p,e)=>({
   kind:'team',id:p.id,label:p.name,host:p.mine,city:e.city,skill:p.skill,task:p.task,
   minutes:p.minutes,deadline:e.deadline||e.starts,proceed:term=>apply(p,m,term)
  })
  const hosted=(state.referrals?.offers||[]).filter(o=>o.mine&&o.available&&!state.referrals.restricted).map(referral)
  for(const p of state.projects.filter(p=>p.mine&&p.stage==='open')){
   const e=events().find(e=>e.name.length>=5&&norm(p.name+' '+p.brief).includes(norm(e.name)))
   if(e)hosted.push(project(p,e))
  }
  const targets=[...matches.map(referral),...contests.filter(c=>c.team).map(c=>project(c.team,c.event)),...jobs.map(j=>job(j.r))]
  const signature=JSON.stringify([hosted.map(h=>h.id),state.profile.expires,m?.revision,m?.paused,matches.map(o=>o.id),jobs.map(j=>j.r.id),contests.map(c=>[c.event.name,c.team?.id]),threads.map(t=>[t.id,t.mine,t.theirs,t.decision,t.notes?.length])])
  if(previous===signature)return
  if(m&&!m.paused&&(matches.length||ranked.length||jobs.length)){
   window.dispatchEvent(new CustomEvent('citymatches',{detail:{count:matches.length,jobs:jobs.length,events:ranked.length}}))
  }
  previous=signature
  meetings.update(m?.paused?[]:[...targets,...hosted])
  panel.replaceChildren()
  if(!m?.paused)for(const item of hosted){
   const card=el('article','')
   card.append(el('strong',item.label),meetings.button(item))
   panel.append(card)
  }
  if(!m||m.paused){
   toggle.textContent=m?'Agent paused':'Set up agent'
   if(hosted.length&&!m)toggle.textContent='Host meetings'
   panel.append(el('p',m?'Your matching tools are paused.':'Save a skill, experience and interest for private matching.'),link('Open workspace ↗','#workspace'))
   return
  }
  toggle.textContent='My matches · '+count+(threads.length?' · '+threads.length+' requests':'')
  const headings=['Referrals','Jobs','Hackathons','Competitions']
  const tabs=el('div','')
  const list=el('section','')
  function show(name){
   category=name
   list.replaceChildren()
   for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.textContent===name))
   if(name==='Referrals'){
    list.append(el('p',state.referrals.restricted||!toolEnabled(m,'referrals')?'Referral matching unavailable.':matches.length+' open offers within your saved criteria. Provider affiliation is unverified.'))
    for(const t of threads){
     const offer=state.referrals.offers.find(o=>o.id===t.offer)
     if(!offer)continue
     const card=el('article','')
     const status=t.mine&&t.theirs?'Connected · '+(t.notes?.length||0)+' messages':
      t.mine?'Waiting for the other member':t.theirs?'Other member approved · Review introduction':
      offer.topic&&!t.decision?(t.provider?'Waiting for screening reply':'Screening question available'):'Introduction pending'
     card.append(el('strong',offer.job),el('small',status),link('Review in inbox ↗','#referrals'))
     list.append(card)
    }
    for(const offer of matches){
     const entry=forSkill(m,offer.skill)
     const card=el('article','')
     card.append(el('strong',offer.job),el('small',offer.skill+' · '+entry.years+' years · Experience in range'),
      meetings.button(referral(offer)),action('Review introduction',async e=>{
       const btn=e.currentTarget
       btn.disabled=true
       try{await review(m,entry,offer,btn)}
       catch{card.append(el('p','Could not verify the selected project. Refresh before sharing.'))}
       finally{btn.disabled=false}
      }))
     list.append(card)
    }
    list.append(link('Requests and replies ↗','#referrals'))
   }else if(name==='Jobs'){
    list.append(el('p',toolEnabled(m,'jobs')?jobs.length+' skill and experience matches. Check remaining employer requirements.':'Job matching is disabled.'))
    for(const {r,reasons} of jobs.slice(0,30)){
     const card=el('article','')
     card.append(link(r.company+' · '+r.role,r.url),el('small',r.city+' · '+reasons.join(' · ')),meetings.button(job(r)))
     list.append(card)
    }
   }else{
    const rows=contests.filter(({event})=>event.category===name.slice(0,-1))
    list.append(el('p',rows.length+' upcoming · Confirm eligibility, registration and team rules with the organizer.'))
    for(const {event:e,reasons,team:opening} of rows.slice(0,30)){
     const card=el('article','')
     card.append(link(e.name,e.url),el('small',e.city+' · '+(e.deadline||e.starts||'').slice(0,10)+' · '+(reasons.join(', ')||'Eligibility unverified')))
     if(opening)card.append(meetings.button(project(opening,e)),action('Review team introduction',()=>apply(opening,m)))
     else card.append(action('Prepare team',()=>group({title:e.name})),action('Find teammates',()=>team({title:e.name,url:e.url})))
     list.append(card)
    }
   }
   for(const a of list.querySelectorAll('a[href^="https:"]')){a.target='_blank';a.rel='noopener noreferrer'}
  }
  for(const name of headings)tabs.append(action(name,()=>show(name)))
  panel.append(tabs,list)
  show(category)
 }
 async function scan(){
  if(!document.body.hasAttribute('data-world')||demo||document.hidden)return
  if(busy){dirty=true;return}
  const token=generation
  busy=true
  try{
   const state=await read()
   if(token!==generation)return
   if(!state.profile||Date.parse(state.profile.expires)<=Date.now()){
    stop()
    panel.append(el('p','Create a private profile to match opportunities.'),link('Open workspace ↗','#workspace'))
    return
   }
   if(!stream&&window.EventSource){
    stream=new EventSource('/api/referrals/stream')
    stream.onmessage=scan
   }
   paint(state)
  }catch{
   if(token===generation){previous='';panel.replaceChildren(action('Retry matching',scan))}
  }finally{
   busy=false
   if(dirty){dirty=false;scan()}
  }
 }
 toggle.onclick=()=>{
  if(panel.hidden){
   if(document.getElementById('team-toggle').getAttribute('aria-expanded')==='true')document.getElementById('team-toggle').click()
   if(!panel.childNodes.length)panel.textContent='Matching opportunities…'
   scan()
  }
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
 }
 document.getElementById('team-toggle').addEventListener('click',()=>{
  panel.hidden=true;toggle.setAttribute('aria-expanded','false')
 })
 window.addEventListener('b4r:clear-drafts',stop)
 window.addEventListener('b4r:action-saved',scan)
 document.addEventListener('visibilitychange',scan)
 toggle.hidden=demo
 return {stop,scan,start(){
  stop()
  if(!demo){scan();timer=setInterval(scan,60000)}
 }}
}
