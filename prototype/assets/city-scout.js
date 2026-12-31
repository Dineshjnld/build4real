import {decision,verified,affiliation} from './decision.js'
import {installAdvisor,explainButton} from './local-advisor.js'
import {officeFor} from './hyderabad.js'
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
 const now=Date.now()
 const contests=events.flatMap(event=>{
  const end=event.deadline||event.starts
  const closes=end?Date.parse(end.length===10?end+'T23:59:59Z':end):Infinity
  if(!(closes>now))return []
  const future=Date.parse(event.opens)>now
  const title=norm(event.name)
  const text=' '+[title,...(event.themes||[])].map(norm).join(' ').replace(/[^\p{L}\d+#]+/gu,' ')+' '
  const reasons=[...new Set(interests.filter(term=>text.includes(' '+term+' ')))]
  const candidates=future?[]:teams.filter(p=>title.length>=5&&norm(p.name+' '+p.brief).includes(title)&&
   (p.minutes||0)*60000<=closes-now)
  const experience=p=>skillSet(memory).find(e=>norm(e.skill)===norm(p.skill))?.years||0
  candidates.sort((a,b)=>experience(b)-experience(a)||a.minutes-b.minutes)
  return [{event,reasons,team:candidates[0],candidates,future}]
 }).sort((a,b)=>Number(!!b.team)-Number(!!a.team)||b.reasons.length-a.reasons.length)
 return {jobs,matches,contests}
}

export function exactOffer(row,offers){
 return offers.find(o=>o.available===true&&o.source&&o.source===row.url&&
  o.job===[row.company,row.role,row.city].join(' · '))
}
async function rank(state,rows,events){
 const result=scanOpportunities(state,rows,events)
 const memory=state.referrals?.memory
 if(!memory||memory.paused||!window.Worker)return result
 const keys=result.jobs.map(j=>j.r.role).concat(result.contests.map(c=>[c.event.name,...(c.event.themes||[])].join(' ')))
 const data={rows:rows.filter(r=>!r.cached).map(({role,skills})=>({role,skills})),
  skills:skillSet(memory).map(s=>s.skill),titles:keys}
 let worker,timer
 try{
  worker=new Worker(new URL('./fit-model.js',import.meta.url),{type:'module'})
  const scores=await new Promise((resolve,reject)=>{
   timer=setTimeout(reject,3000)
   worker.onmessage=e=>resolve(e.data)
   worker.onerror=reject
   worker.postMessage(data)
  })
  result.jobs.forEach((j,i)=>j.affinity=scores[i])
  result.contests.forEach((c,i)=>c.affinity=scores[result.jobs.length+i])
  result.jobs.sort((a,b)=>Number(!!exactOffer(b.r,result.matches))-Number(!!exactOffer(a.r,result.matches))||b.rank-a.rank||b.affinity-a.affinity)
  result.contests.sort((a,b)=>Number(!!b.team)-Number(!!a.team)||b.reasons.length-a.reasons.length||b.affinity-a.affinity)
  result.local=true
 }catch{/* Rule-based ranking stays available without module workers. */}
 finally{clearTimeout(timer);worker?.terminate()}
 return result
}

export function installScout({read,roles,events,review,apply,group,team,demo}){
 const meetings=installMeetings()
 installAdvisor(document.getElementById('city-tour'))
 const advisor=document.getElementById('browser-advisor')
 const sandbox=document.createElement('form')
 sandbox.innerHTML='<label>Skill <input name="skill" placeholder="Python" maxlength="50" required></label><label>Years <input type="number" name="years" min="0" max="80" value="2" required></label><button>Find local matches</button><section aria-live="polite"></section>'
 advisor.querySelector('summary').after(sandbox)
 let searchVersion=0
 function routeMatches(items){
  window.dispatchEvent(new CustomEvent('citylocaljobs',{detail:items}))
 }
 const localResults=sandbox.querySelector('section')
 sandbox.onsubmit=async e=>{
  e.preventDefault()
  const version=++searchVersion
  const skill=sandbox.elements.skill.value.trim()
  if(!skill)return
  const memory={skill,interest:skill,years:sandbox.elements.years.valueAsNumber,tools:{jobs:true,referrals:false,drafts:false}}
  const catalog=roles()
  const result=await rank({projects:[],referrals:{memory}},catalog,events())
  if(version!==searchVersion)return
  const mapped=result.jobs.map(({r,affinity,rank})=>({
   kind:'job',id:r.id||r.url,label:r.company+' · '+r.role,city:r.city,score:decision({rank},null,affinity).score
  })).filter(officeFor).sort((a,b)=>b.score-a.score)
  routeMatches(mapped)
  localResults.replaceChildren(el('p',result.jobs.length+' skill and experience fits · '+catalog.length+' current jobs checked on device'))
  if(mapped.length){
   const stopWalk=action('Stop office visits',()=>{
    routeMatches([])
    stopWalk.replaceWith(el('small','Local office visits stopped.'))
   })
   localResults.append(el('p',mapped.length+' matches at companies with Hyderabad map pins. Worksites are unconfirmed.'),
    el('small','First company visit: '+officeFor(mapped[0]).company),stopWalk)
  }else localResults.append(el('small','No matches at companies with Hyderabad map pins.'))
  for(const j of result.jobs.slice(0,5)){
   const fit=decision(j,null,j.affinity)
   const item=el('article','')
   const a=link(j.r.company+' · '+j.r.role,j.r.url)
   a.target='_blank';a.rel='noopener noreferrer'
   item.append(a,el('small',j.r.city+' · '+fit.why),explainButton({skill,years:memory.years,role:j.r.role,requiredYears:j.r.years}))
   localResults.append(item)
  }
  for(const c of result.contests.filter(c=>!c.future&&c.reasons.length).slice(0,3)){
   localResults.append(el('p',c.event.category+' · '+c.event.name+' · Confirm organizer eligibility'),explainButton({skill,event:c.event.name,themes:c.event.themes}))
  }
 }
 advisor.ontoggle=()=>{
  if(advisor.open){
   if(!panel.hidden)toggle.click()
   if(document.getElementById('team-toggle').getAttribute('aria-expanded')==='true')document.getElementById('team-toggle').click()
  }
 }
 const toggle=document.getElementById('city-picks'),panel=document.getElementById('city-results')
 const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
 const action=(label,run)=>Object.assign(el('button',label),{type:'button',onclick:run})
 const link=(label,href)=>Object.assign(el('a',label),{href})
 let generation=0,stream,timer,category='Referrals',previous='',busy=false,dirty=false
 function stop(){
  searchVersion++;routeMatches([]);localResults.replaceChildren()
  meetings.close();meetings.update([])
  generation++
  stream?.close();stream=null;clearInterval(timer)
  panel.hidden=true;panel.replaceChildren();previous=''
  toggle.textContent='My matches';toggle.setAttribute('aria-expanded','false')
 }
 function paint(state,result){
  const m=state.referrals?.memory
  const {jobs,matches,contests}=result
  matches.sort((a,b)=>Number(verified(b))-Number(verified(a)))
  for(const job of jobs)job.fit=decision(job,exactOffer(job.r,matches),job.affinity)
  jobs.sort((a,b)=>b.fit.score-a.fit.score)
  const ranked=contests.filter(c=>!c.future&&(c.reasons.length||c.team))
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
  const hosted=(state.referrals?.offers||[]).filter(o=>o.mine&&verified(o)&&!state.referrals.restricted).map(referral)
  for(const p of state.projects.filter(p=>p.mine&&p.stage==='open')){
   const e=events().find(e=>e.name.length>=5&&norm(p.name+' '+p.brief).includes(norm(e.name)))
   if(e)hosted.push(project(p,e))
  }
  const targets=[...matches.filter(verified).map(referral),...contests.filter(c=>c.team).map(c=>project(c.team,c.event)),...jobs.map(j=>job(j.r))]
  const signature=JSON.stringify([result.local,hosted.map(h=>h.id),state.profile.expires,m?.revision,m?.paused,matches.map(o=>[o.id,verified(o)]),jobs.map(j=>j.r.id),contests.map(c=>[c.event.name,c.team?.id,c.future,c.candidates.length]),threads.map(t=>[t.id,t.mine,t.theirs,t.decision,t.notes?.length])])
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
  const insight=el('div','')
  insight.className='fit-summary'
  insight.append(el('strong',result.local?'Ranked in this browser':'Rule-based matching'),
   el('small',jobs.length+' role fits · '+matches.length+' referral offers · '+ranked.length+' related events'))
  const top=jobs.map(j=>exactOffer(j.r,matches)).find(o=>verified(o)&&officeFor(referral(o)))
  if(top){
   const auto=action('Walk and negotiate · 72 h',()=>{
    if(!verified(top))return scan()
    panel.hidden=true
    toggle.setAttribute('aria-expanded','false')
    meetings.negotiateFirst(referral(top))
   })
   insight.append(el('small','Reviewed provider · '+top.job+' · Allow screening and a review within 72 hours. No project or identity shared.'),auto)
  }
  panel.prepend(insight)
  const headings=['Referrals','Jobs','Hackathons','Competitions','Events']
  const tabs=el('div','')
  const list=el('section','')
  function show(name){
   category=name
   list.replaceChildren()
   for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.textContent===name))
   if(name==='Referrals'){
    list.append(el('p',state.referrals.restricted||!toolEnabled(m,'referrals')?'Referral matching unavailable.':matches.length+' open offers within your saved criteria. Check the affiliation status on each offer.'))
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
      ...(verified(offer)?[meetings.button(referral(offer))]:[]),action('Review introduction',async e=>{
       const btn=e.currentTarget
       btn.disabled=true
       try{await review(m,entry,offer,btn)}
       catch{card.append(el('p','Could not verify the selected project. Refresh before sharing.'))}
       finally{btn.disabled=false}
      }))
     card.append(el('small',affiliation(offer)),explainButton({job:offer.job,skill:offer.skill,years:entry.years,minimum:offer.minimum,screening:offer.topic,provider:affiliation(offer)}))
     list.append(card)
    }
    list.append(link('Requests and replies ↗','#referrals'))
   }else if(name==='Jobs'){
    list.append(el('p',toolEnabled(m,'jobs')?jobs.length+' skill and experience matches. Check remaining employer requirements.':'Job matching is disabled.'))
    for(const {r,reasons,fit} of jobs.slice(0,30)){
     const card=el('article','')
     card.append(link(r.company+' · '+r.role,r.url),el('small',r.city+' · '+reasons.join(' · ')),...(r.city==='Hyderabad'&&!officeFor(job(r))?[el('small','City only · Office unverified')]:[meetings.button(job(r))]))
     card.append(el('small','Priority '+fit.score+'/100 · '+fit.why),explainButton({role:r.role,skills:reasons,requiredYears:r.years,criteria:fit.why}))
     const offer=exactOffer(r,matches)
     if(offer){
      card.append(el('small','Matching offer · '+affiliation(offer)),...(verified(offer)?[meetings.button(referral(offer))]:[]))
     }else card.append(el('small','No eligible referral offer for this listing'))
     list.append(card)
    }
   }else{
    const rows=contests.filter(({event})=>name==='Events'||event.category===name.slice(0,-1))
    list.append(el('p',rows.length+' upcoming · Confirm eligibility, registration and team rules with the organizer.'))
    for(const {event:e,reasons,team:opening,candidates,future} of rows.slice(0,30)){
     const card=el('article','')
     card.append(link(e.name,e.url),el('small',e.city+' · '+(e.deadline||e.starts||'').slice(0,10)+' · '+(reasons.join(', ')||'Eligibility unverified')))
     if(future){
      card.append(el('small','Registration opens '+e.opens.slice(0,10)+' · Team outreach paused'))
     }else if(opening){
      card.append(el('strong','Best team fit · '+opening.skill+' · '+opening.minutes+' min'),el('small',opening.task+' · '+candidates.length+' suitable opening(s)'),
       meetings.button(project(opening,e)),action('Review team introduction',()=>apply(opening,m)))
     }
     else card.append(action('Prepare team',()=>group({title:e.name})),action('Find teammates',()=>team({title:e.name,url:e.url})))
     const details=el('details','')
     details.append(el('summary','Eligibility checks'),el('small','Date checked · Age, location, student status and organizer restrictions require confirmation.'))
     card.append(details,explainButton({event:e.name,matchingTerms:reasons,task:opening?.task,skill:opening?.skill,eligibility:"Check organizer rules"}))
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
   const result=await rank(state,roles(),events())
   if(token!==generation)return
   paint(state,result)
  }catch{
   if(token===generation){previous='';panel.replaceChildren(action('Retry matching',scan))}
  }finally{
   busy=false
   if(dirty){dirty=false;scan()}
  }
 }
 toggle.onclick=()=>{
  advisor.open=false
  if(panel.hidden){
   if(document.getElementById('team-toggle').getAttribute('aria-expanded')==='true')document.getElementById('team-toggle').click()
   if(!panel.childNodes.length)panel.textContent='Matching opportunities…'
   scan()
  }
  panel.hidden=!panel.hidden
  toggle.setAttribute('aria-expanded',String(!panel.hidden))
 }
 document.getElementById('team-toggle').addEventListener('click',()=>{
  advisor.open=false
  panel.hidden=true;toggle.setAttribute('aria-expanded','false')
 })
 window.addEventListener('b4r:clear-drafts',stop)
 window.addEventListener('b4r:action-saved',scan)
 window.addEventListener('cityrescan',scan)
 document.addEventListener('visibilitychange',scan)
 toggle.hidden=demo
 return {stop,scan,start(){
  stop()
  if(!demo){scan();timer=setInterval(scan,60000)}
 }}
}
