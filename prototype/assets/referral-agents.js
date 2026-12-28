// Local capability boundary. A provider may ask one typed question. No free
// text from offers, applicants or model output is ever executed as a tool.
export const questions=Object.freeze({
 testing:'How did you test the project?',
 debugging:'What bug did you diagnose and how did you fix it?',
 ownership:'Which part did you implement yourself?'
})

export function toolEnabled(memory,tool){
 return !!memory&&!memory.paused&&['jobs','referrals','drafts'].includes(tool)&&
  (memory.tools===undefined||memory.tools?.[tool]===true)
}

export const skillSet=memory=>memory?[memory,...(memory.skills||[]).filter(s=>s.enabled)]:[]
export const forSkill=(memory,skill)=>skillSet(memory).find(s=>s.skill===skill)
export function shortlistReferrals(offers,threads,memory){
 if(!toolEnabled(memory,'referrals'))return []
 const contacted=new Set(threads.map(t=>t.offer))
 const interest=memory.interest.trim().toLowerCase()
 if(!interest)return []
 const bySkill=new Map(skillSet(memory).map(s=>[s.skill,s]))
 return offers.filter(o=>{
  const entry=bySkill.get(o.skill)
  return entry&&!o.mine&&!contacted.has(o.id)&&isOpen(o)&&entry.years>=o.minimum&&
   entry.years<=(o.maximum??80)&&o.job.toLowerCase().includes(interest)
 })
}

export function isOpen(offer){
 return !!offer&&offer.available!==false&&(!offer.source||Date.parse(offer.until)>Date.now())
}

// Only pass public job identifiers to the guide. Never infer an offer from
// a shared employer, career portal or skill alone.
export function matchingOffers(rows,{offers=[],threads=[],memory,restricted}={}){
 if(restricted||!toolEnabled(memory,'jobs')||!toolEnabled(memory,'referrals'))return []
 const open=shortlistReferrals(offers,threads,memory)
 return rows.filter(row=>open.some(o=>o.available===true&&o.source===row.url&&
  o.job===[row.company,row.title,row.city].join(' · '))).map(r=>r.company+' · '+r.title)
}

export function incomingCounts(snapshot){
 return new Map((snapshot?.threads||[]).filter(t=>t.mine&&t.theirs&&t.peer)
  .map(t=>[t.id,(t.notes||[]).filter(n=>n.mine===false).length]))
}

// The provider's saved policy is delivered by the server to the member's
// browser. Only the topic identifier can select a private capability.
export function challenge(offer,thread){
 if(!offer?.topic||!Object.hasOwn(questions,offer.topic)||offer.id!==thread.offer||
    thread.provider||thread.mine||thread.theirs||thread.decision||thread.peer)return null
 return Object.freeze({id:thread.id,topic:offer.topic,question:questions[offer.topic],record:thread.record})
}

export async function privateFields(revision,topic,editing=false,record=null){
 if(topic!==undefined&&!Object.hasOwn(questions,topic))throw Error('Unknown question.')
 const suffix=topic?'?'+new URLSearchParams(editing?{edit:topic}:record?{topic,record}:{topic}):''
 const r=await fetch('/api/referrals/evidence'+suffix,{
  credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)
 })
 if(!r.ok)throw Error('Private notes unavailable. Refresh your workspace.')
 const data=await r.json()
 if(!revision||revision!==data.revision)throw Error('Your preferences changed. Refresh your workspace.')
 return data.fields
}

// Preparing a reply never sends it. The server derives the exact answer from
// the immutable revision when the owner explicitly authorizes the disclosure.
export async function draftReply(task,revision,read=privateFields){
 if(!task||!Object.hasOwn(questions,task.topic)||!revision)throw Error('Invalid request.')
 const {id,topic}=task
 const fields=await read(revision,topic,false,task.record)
 const answer=Object.hasOwn(fields,topic)?fields[topic]:null
 if(typeof answer!=='string'||!answer.trim())return null
 return {answer,grant:{op:'respond_screening',id,revision,topic,decision:'share'}}
}

// Local, read-only intent routing. The input is never passed to a model,
// stored in the address bar or interpreted as a write instruction.
const normal=s=>s.toLowerCase().trim().replace(/[?!.,]+$/g,'')
const stop=new Set('a an and are at available by can could city companies company do find for from give have i in is jobs job list local me my near of on open opportunities please referral referrals roles role search show skills skill some the there to with you'.split(' '))
// A list is a union of places, unlike a normal AND search over role terms.
// Resolve every name against the current browser index before opening a map.
function parsePlaces(input){
 const segment=input.replace(/,\s+and\s+/gu,',')
 const names=segment.split(/\s*,\s*|\s+(?:and|vs\.?|versus|with|&)\s+/u).map(n=>n.trim())
 if(names.length>5||new Set(names).size!==names.length||
    names.some(n=>!/^\p{L}[\p{L}\p{M} .'-]{0,79}$/u.test(n)))return null
 return names
}
export const outcomes=Object.freeze(['Referred','Applied','Interviewing','Offer received','Hired','Not proceeding'])
export function routeDeskQuery(input){
 const q=normal(input)
 if(!q||/\b(send|approve|accept|apply|reject|submit|delete|forget|share|withdraw|change|edit|email|contact|ignore|reveal|post|create|block|unblock|report|update|mark|close)\b/.test(q))return null
 const target=q.replace(/^(?:show |view |open |list |review )?(?:my )?/,'')
 const watch=q.match(/^(?:watch|monitor) (jobs|referrals) in (.+)$/u)
 const compare=q.match(/^compare (?:(?:jobs|opportunities) in )?(.+)$/u)
 if(watch||compare){
  const places=parsePlaces(watch?watch[2]:compare[1])
  if(!places||compare&&places.length<2)return null
  if(places.length===1)return {map:'roles',watch:{tool:watch[1],city:places[0]}}
  return {map:'roles',watch:watch?{tool:watch[1],cities:places}:{cities:places}}
 }
 if(/^(watch|monitor|compare)\b/.test(q))return null
 if(/^(alerts|scout alerts|new matches|scheduled matches|job alerts)$/.test(target))return {view:'Matches',filter:'alerts'}
 if(/^(?:progress|outcomes|referral outcomes|application progress)$/.test(target))return {view:'Inbox',filter:'outcomes'}
 const stage=outcomes.find(s=>s.toLowerCase()===target)||({interviews:'Interviewing',applications:'Applied','job offers':'Offer received'})[target]
 if(typeof stage==='string')return {view:'Inbox',filter:'outcomes',stage}
 if(/^(?:map|show|plot) (?:my )?(?:matches|referrals)(?: on (?:the )?map)?$/.test(q)&&q.includes('map'))return {map:'referrals'}
 if(/^(?:map|show|plot) (?:my )?(?:job picks|recommended jobs|jobs for me)(?: on (?:the )?map)?$/.test(q)&&q.includes('map'))return {map:'picks'}
 if(q.startsWith('map ')||q.endsWith(' on the map')){
  const text=q.replace(/^map /,'').replace(/ on the map$/,'')
  const terms=text.split(/\s+/).filter(s=>s!=='all'&&!stop.has(s))
  return {map:'roles',terms}
 }
 if(/^(show |view |open )?(my )?(offers|referral offers)$/.test(q))return {view:'My offers'}
 if(/^(show |view |open )?(my )?(inbox|requests|introductions)$/.test(q))return {view:'Inbox'}
 if(/^(show |view |open |review )?(my )?(questions|follow-ups|pending questions)$/.test(q))return {view:'Inbox',filter:'questions'}
 if(/^(show |view |open |review )?(my )?(shared answers|shared notes|disclosures)$/.test(q))return {view:'Inbox',filter:'disclosures'}
 if(/^(show |view |open |review )?(my )?(chats|conversations|messages|connections)$/.test(q))return {view:'Inbox',filter:'connected'}
 if(/^(show |view |open |review )?(my )?(pending|pending approvals|approvals|what needs my approval|what needs my attention|action needed|which requests need approval)$/.test(q))return {view:'Inbox',filter:'pending'}
 if(/^(why|explain)\b/.test(q))return {view:'Matches',filter:'explain'}
 if(/^(show |view |open |find )?(my )?(matches|matched roles|referrals)$/.test(q))return {view:'Matches'}
 if(/^(show |view |open |find )?(my )?(job picks|recommended jobs|role suggestions|jobs for me)$/.test(q))return {view:'Matches',filter:'picks'}
 const terms=q.split(/\s+/).filter(s=>!stop.has(s))
 if(!terms.length||terms.length>10)return null
 return {view:'Matches',filter:'roles',terms}
}

// Only fixed read commands can cross from Ask AI to the private workspace.
// Unknown personal requests stay in the editor for correction.
export function privateDeskCommand(text){
 const q=normal(text.replace(/\s+/g,' '))
 const intent=routeDeskQuery(q)
 const commands={disclosures:'My shared answers',questions:'Review questions',pending:'Pending approvals',
  connected:'My chats',picks:'My job picks',alerts:'My alerts',outcomes:'My progress'}
 if(intent?.filter&&Object.hasOwn(commands,intent.filter)&&!intent.stage)return commands[intent.filter]
 if(intent?.view==='Inbox'&&!intent.filter)return 'My inbox'
 if(intent?.view==='My offers')return 'My offers'
 if(/^(?:show |view |open )?my (?:matches|referrals|matched roles)$/.test(q))return 'My referrals'
 if(/\b(?:shared (?:answers?|notes?)|disclosures?|private (?:notes?|messages?|chats?)|my (?:profile|referrals?|offers?|evidence|answers?|notes?|inbox|chats?|approvals?|job picks|alerts?|applications?|progress)|(?:withdraw|revoke|share|send|approve|reject|delete) (?:my |the |this )?(?:answers?|notes?|requests?|referrals?|introductions?))\b/i.test(q))return false
 return null
}

// Public text only. Build once for each immutable catalog snapshot, then
// intersect the shortest posting list first, retaining the original order.
// Alias expansion is for discovery only. Screening still requires exact evidence.
export function roleLookup(catalog,dictionary={}){
 const postings=new Map(),aliases=new Map()
 for(const [key,value] of Object.entries(dictionary)){
  if(typeof value!=='string')continue
  const canonical=normal(value)
  if(!aliases.has(canonical))aliases.set(canonical,[])
  aliases.get(canonical).push(normal(key))
 }
 for(const row of catalog){
  const tokens=new Set()
  for(const value of [row.company,row.role,row.city,...row.skills]){
   const field=normal(value)
   tokens.add(field)
   for(const term of field.split(/[\s/–-]+/))tokens.add(term)
  }
  for(const skill of row.skills){
   for(const alias of aliases.get(normal(skill))||[])tokens.add(alias)
  }
  for(const token of tokens){
   if(!postings.has(token))postings.set(token,new Set())
   postings.get(token).add(row)
  }
 }
 return terms=>{
  if(!terms.length)return catalog.slice()
  const lists=terms.map(term=>postings.get(term))
  if(lists.some(list=>!list))return []
  lists.sort((a,b)=>a.size-b.size)
  return Array.from(lists[0]).filter(row=>lists.every(list=>list.has(row)))
 }
}
export function searchRoles(catalog,terms,dictionary={}){
 return roleLookup(catalog,dictionary)(terms)
}

// Editorial relationships between public skill concepts, separate from aliases.
// These edges can suggest a new query. They never satisfy a screening rule.
const skillEdges=[
 ['TypeScript','extends','JavaScript'],
 ['React','uses','JavaScript'],['Node.js','runs','JavaScript'],
 ['Express','runs on','Node.js'],['React Native','uses','React'],
 ['Django','uses','Python'],['FastAPI','uses','Python'],
 ['PyTorch','supports','Python'],['TensorFlow','supports','Python'],
 ['PostgreSQL','supports','SQL'],['Tailwind CSS','uses','CSS'],
 ['Machine Learning','is part of','AI'],
 ['PyTorch','supports','Machine Learning'],['TensorFlow','supports','Machine Learning']
]
export function relatedSearches(terms,dictionary,lookup){
 // Restrict replacements to one known skill. Never drop a city or another
 // search condition, and never infer that a person has a related skill.
 const label=terms.join(' ')
 if(!Object.hasOwn(dictionary,label))return []
 const skill=dictionary[label],options=[]
 for(const [from,relation,to] of skillEdges){
  const target=skill===from?to:skill===to?from:null
  if(!target)continue
  const command=target+' roles'
  const intent=routeDeskQuery(command)
  if(intent?.filter!=='roles')continue
  const count=lookup(intent.terms).length
  if(count)options.push({target,command,count,reason:from+' '+relation+' '+to})
 }
 return options.sort((a,b)=>b.count-a.count||a.target.localeCompare(b.target)).slice(0,3)
}

function cityTotals(roles){
 const cities=new Map(),all=new Set()
 for(const r of roles){
  if(!cities.has(r.city))cities.set(r.city,{size:0,companies:new Set()})
  const place=cities.get(r.city)
  place.size++
  place.companies.add(r.company)
  all.add(r.company)
 }
 const places=[...cities.keys()].filter(Boolean).slice(0,2)
 return selected=>{
  const place=cities.get(selected)
  return {chosen:selected||null,places:places.slice(),
   marketSize:selected?(place?.size??0):roles.length,
   companyCount:selected?(place?.companies.size??0):all.size}
 }
}
export function guideCounts(roles,selected){
 return cityTotals(roles)(selected)
}

function currentListings(rows,now){
 const index=[]
 let until=Infinity
 for(const r of rows){
  if(!r.checked||!r.url?.startsWith('https://')||r.id.startsWith('curated-'))continue
  const start=Date.parse(r.checked)
  const end=Math.min(start+(r.board?14:7)*86400000,r.deadline?Date.parse(r.deadline):Infinity)
  if(!(end>now&&end>start))continue
  if(start>now){until=Math.min(until,start);continue}
  until=Math.min(until,end)
  index.push(r)
 }
 return {index,until}
}
export function indexedRoles(rows,now=Date.now()){
 return currentListings(rows,now).index
}

// One immutable public feed per tab. Account data, rankings and grants never
// enter this cache. A feed replacement, clock rollback or time boundary
// invalidates it, including a future listing becoming eligible.
export function createRoleDirectory(){
 let last
 return (rows,dictionary,now=Date.now())=>{
  if(last?.rows===rows&&last.dictionary===dictionary&&last.at<=now&&now<last.until)return last.view
  const {index,until}=currentListings(rows,now)
  let search,totals,byEmployer
  const display=Object.freeze([...rows.filter(r=>r.id.startsWith('curated-')),...index])
  function companyJobs({name,city,careers,reviewed}){
   if(reviewed)return []
   if(!byEmployer){
    byEmployer=new Map()
    for(const row of display){
     if(!byEmployer.has(row.company))byEmployer.set(row.company,new Map())
     const locations=byEmployer.get(row.company)
     if(!locations.has(row.city))locations.set(row.city,[])
     locations.get(row.city).push(row)
    }
   }
   return (byEmployer.get(name)?.get(city)||[]).filter(r=>!r.board||r.board===careers)
  }
  const view=Object.freeze({
   display,companyJobs,
   index:Object.freeze(index),
   lookup:terms=>(search??=roleLookup(index,dictionary))(terms),
   counts:city=>(totals??=cityTotals(index))(city)
  })
  last={rows,dictionary,at:now,until,view}
  return view
 }
}

import {termMatcher} from './term-match.js'
function assessJobs(memory){
 const entries=skillSet(memory).map(e=>({name:e.skill,skill:normal(e.skill),years:e.years}))
 const interest=termMatcher(normal(memory.interest))
 return r=>{
  const tags=new Set(r.skills.map(normal))
  const shared=entries.filter(e=>tags.has(e.skill))
  const senior=/\b(senior|sr|staff|principal|lead|director|head|vp|manager|architect)\b/i.test(r.role)
  const fit=shared.filter(e=>{
   if(!Number.isInteger(e.years)||e.years<0)return false
   if(senior&&(e.years===0||!r.years))return false
   if(!r.years)return e.years>0
   return e.years>=r.years[0]&&(r.years[1]==null||e.years<=r.years[1])
  })
  const keyword=[r.company,r.role,r.city].some(s=>interest.test(s))
  return {shared,fit,keyword,senior}
 }
}

export function explainJob(r,memory){
 if(!toolEnabled(memory,'jobs'))return null
 const {shared,fit,keyword,senior}=assessJobs(memory)(r)
 const notes=[]
 if(!shared.length)notes.push(r.skills.length?'No enabled skill matches a listing tag.':'The listing has no skill tags to compare.')
 for(const e of shared){
  const value=e.years+(e.years===1?' year':' years')
  const verdict=senior&&!e.years?'senior title outside entry level':
   !r.years&&(senior||!e.years)?'experience unverified · excluded from picks':
   !r.years?'employer range unknown':fit.includes(e)?'within range':
   e.years<r.years[0]?'below minimum':'above maximum'
  notes.push(e.name+' · '+value+' · '+verdict)
 }
 if(r.years)notes.push('Listed experience in years · '+r.years[0]+(r.years[1]==null?'+':'–'+r.years[1]))
 else notes.push('Confirm experience requirements with the employer.')
 notes.push(keyword?'Your keyword boosts this role.':'Your keyword gives no ranking boost.')
 return {matched:fit.length>0,notes}
}

export function jobPicks(roles,memory){
 if(!toolEnabled(memory,'jobs'))return []
 const ranked=[],assess=assessJobs(memory)
 for(const r of roles){
  const {fit,keyword}=assess(r)
  if(!fit.length)continue
  const skills=fit.map(e=>e.name)
  const reasons=[...skills,keyword?'Keyword matches':'Related role',r.years?'Experience in range':'Verify experience']
  ranked.push({r,reasons,skills,rank:Number(keyword)+2*Number(!!r.years)})
 }
 return ranked.sort((a,b)=>b.rank-a.rank||Date.parse(b.r.checked)-Date.parse(a.r.checked)||a.r.role.localeCompare(b.r.role))
}

export function matchGaps(offer,memory){
 const missing=[]
 if(!offer.job.toLowerCase().includes(memory.interest.toLowerCase()))missing.push('Keyword missing from role, employer and city')
 const entry=forSkill(memory,offer.skill)
 if(!entry)missing.push(memory.skills?.some(s=>s.skill===offer.skill)?offer.skill+' paused':'Requires '+offer.skill)
 if(entry&&entry.years<offer.minimum)missing.push('Requires '+offer.minimum+' years')
 if(entry&&offer.maximum!=null&&entry.years>offer.maximum)missing.push('Maximum '+offer.maximum+' years')
 return missing
}
