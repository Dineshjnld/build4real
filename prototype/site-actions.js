let jobsSnapshot,jobsSnapshotLoadedAt=0
export function loadJobsSnapshot(){
 if(!jobsSnapshot||jobsSnapshotLoadedAt&&Date.now()-jobsSnapshotLoadedAt>=15000){
  jobsSnapshotLoadedAt=0
  jobsSnapshot=fetch('/assets/jobs.json',{cache:'no-store',signal:AbortSignal.timeout(10000)})
   .then(async response=>{
    if(!response.ok)throw Error('Listings unavailable')
    const data=await response.json()
    if(!Array.isArray(data.jobs)||!Array.isArray(data.boards))throw Error('Invalid listing snapshot')
    jobsSnapshotLoadedAt=Date.now()
    return data
   }).catch(error=>{
    jobsSnapshot=null
    throw error
   })
 }
 return jobsSnapshot
}

// Employer boards can link to their own application flow. Never follow an
// arbitrary URL from a job description. Match the provider and the opening ID.
export function approvedBoardJob(row){
 const direct={
  microsoft:['Microsoft','https://apply.careers.microsoft.com','/careers/job/'],
  oracle:['Oracle','https://careers.oracle.com/en/sites/jobsearch','/job/'],
  amazon:['Amazon','https://www.amazon.jobs/en','/jobs/'],
  wipro:['Wipro','https://careers.wipro.com','/job/']
 }
 if(Object.hasOwn(direct,row.feed)){
  const [name,root,path]=direct[row.feed],key=row.id.slice(row.feed.length+1)
  const w=row.feed==='wipro'
  return row.company===name&&row.city==='Hyderabad'&&row.board===root&&row.id===row.feed+'-'+key&&
   (w?/^Hyderabad-[A-Za-z0-9_-]+\/\d+$/:/^\d+$/).test(key)&&row.url===root+path+key+(w?'/':'')
 }
 const match=/^([a-z0-9_-]+)-(\d+)$/.exec(row.id)
 if(!match)return false
 const [,provider,id]=match
 const branded={
  stripe:['https://stripe.com/jobs/search','https://stripe.com/jobs/search?gh_jid='+id],
  groww:['https://job-boards.eu.greenhouse.io/groww','https://job-boards.eu.greenhouse.io/groww/jobs/'+id],
  mongodb:['https://www.mongodb.com/careers','https://www.mongodb.com/careers/job/?gh_jid='+id],
  druva:['https://www.druva.com/why-druva/explore/careers','https://www.druva.com/why-druva/explore/careers/jobs/'+id+'/?gh_jid='+id],
  elastic:['https://jobs.elastic.co/jobs','https://jobs.elastic.co/jobs?gh_jid='+id+'&gh_jid='+id]
 }
 if(Object.hasOwn(branded,provider))return row.board===branded[provider][0]&&row.url===branded[provider][1]
 return row.board==='https://job-boards.greenhouse.io/'+provider&&row.url===row.board+'/jobs/'+id
}
import {match,tasks} from './board.js'
import {questions} from './assets/referral-agents.js'
let dictionary
export function loadTerms(){
 return dictionary??=fetch(new URL('./assets/skill-terms.json',import.meta.url),{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(4500)})
  .then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>{dictionary=null;return {}})
}
const normalize=value=>String(value??'').normalize('NFKC').trim().toLowerCase()
const escapePattern=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const whole=value=>new RegExp('(?<![\\p{L}\\p{N}_])'+escapePattern(value)+'(?![\\p{L}\\p{N}_])','u')
// Match recognized skills as complete tags. Keep partial text search for other terms.
export function directoryMatcher(query,terms){
 const words=normalize(query).split(/\s+/).filter(Boolean)
 const checks=[]
 for(let i=0;i<words.length;){
  let key='',tag=''
  for(let n=Math.min(4,words.length-i);n>0;n--){
   const phrase=words.slice(i,i+n).join(' ')
   if(Object.hasOwn(terms,phrase)){
    key=phrase;tag=normalize(terms[key]);i+=n;break
   }
  }
  if(tag){
   const exact=whole(tag)
   checks.push((text,skills)=>skills.includes(tag)||exact.test(text))
  }else{
   const part=words[i++]
   checks.push((text,skills)=>text.includes(part)||skills.some(s=>s.includes(part)))
  }
 }
 return (fields,skills=[])=>{
  const text=fields.map(normalize).join(' ')
  const tags=skills.map(normalize)
  return checks.every(check=>check(text,tags))
 }
}
export function shortlist(args){
 const own=(key)=>Object.hasOwn(args,key)
 if(!args||typeof args!=='object'||Array.isArray(args)||!own('minutes')||!own('skill')||
    Object.keys(args).length!==2||!['Python','React','Rust','Any'].includes(args.skill)||
    !Number.isInteger(args.minutes)||args.minutes<1||args.minutes>10080)throw new Error('Choose a skill and a whole-minute budget between 1 and 10080.')
 const tasks=match(args.skill==='Any'?[]:[args.skill],args.minutes).slice(0,3)
 return {sample:true,tasks:tasks.map(({id,project,title,skill,minutes,revision,done})=>({id,project,title,skill,minutes,revision,done}))}
}
export const original=[
 {city:'Vijayawada',name:'SandSpace Technologies',sector:'Software engineering',careers:'https://www.sandspacetechnologies.com/careers',
  district:{area:'Patamata',point:[80.66123,16.49327],source:'https://www.sandspacetechnologies.com/contact',geo:'https://www.geonames.org/1260182/'}},
 {city:'Visakhapatnam',name:'Fluentgrid',sector:'Digital infrastructure and energy',careers:'https://fluentgrid.com/careers/'},
 {city:'Vijayawada',name:'Fluentgrid',sector:'Digital infrastructure and energy',careers:'https://fluentgrid.com/jobs/database-engineer-postgresql/'},
 {city:'Visakhapatnam',name:'Miracle Software Systems',sector:'IT services',careers:'https://careers.miraclesoft.com/build-your-career-vizag'},
 {city:'Hyderabad',name:'Skyroot Aerospace',sector:'Launch vehicles',careers:'https://www.skyroot.in/careers'},
 {city:'Hyderabad',name:'Google',sector:'Technology',careers:'https://www.google.com/about/careers/applications/jobs/results/'},
 {city:'Hyderabad',name:'Infosys',sector:'IT services',careers:'https://www.infosys.com/careers/'},
 {city:'Hyderabad',name:'Tata Consultancy Services',sector:'IT services',careers:'https://www.tcs.com/careers'},
 {city:'Hyderabad',name:'Darwinbox',careers:'https://www.darwinbox.com/en-us/careers',
  district:{area:'HITEC City',point:[78.38264,17.44155],source:'https://www.darwinbox.com/en-us/contact-us',geo:'https://en.wikipedia.org/wiki/HITEC_City'}},
 {city:'Bengaluru',name:'Zerodha',careers:'https://careers.zerodha.com/',
  district:{area:'JP Nagar 4th Phase',point:[77.59764,12.90464],source:'https://zerodha.com/contact/',geo:'https://www.openstreetmap.org/node/11618114061'}}
]
export const curated=[
 {name:'Open Agentic Web Challenge',organizer:'Cognizant',category:'Hackathon',city:'Online',url:'https://cognizant-agenticweb.devpost.com/rules',deadline:'2027-01-11T16:00:00Z'},
 {name:'Imagine Cup 2027',organizer:'Microsoft',category:'Competition',city:'Online',url:'https://imaginecup.microsoft.com/en-us',deadline:'2027-02-28',dateOnly:true}
]
let publishCities=()=>{},lookupVersion=0
export function observeDirectory(fn){publishCities=fn}
export function clearDirectoryPreview(){
 ++lookupVersion
 publishCities([])
}
async function directoryAction(args){
 const version=++lookupVersion
 const result=await readDirectory(args)
 if(version===lookupVersion)publishCities([...new Set(result.results.map(r=>r.city))])
 return result
}
// Public network capabilities have no access to account snapshots, drafts or messages.
const evidence=Object.freeze({
 testing:['A concrete case you tested','The expected outcome','The actual result'],
 debugging:['The symptom you saw','How you isolated the cause','How you verified the fix'],
 ownership:['Your specific contribution','What collaborators handled','A way to verify your work']
})
function singleField(args,field){
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==1||!Object.hasOwn(args,field))throw Error('Expected only '+field+'.')
 return args[field]
}
export function readReferralExample(args){
 const topic=singleField(args,'topic')
 if(typeof topic!=='string'||!Object.hasOwn(evidence,topic))throw Error('Choose testing, debugging or ownership.')
 return {sample:true,topic,question:questions[topic],include:[...evidence[topic]],review:'The applicant can skip or approve the exact reply. Both people must approve a referral before chat opens.'}
}
export function readProjectBrief(args){
 const id=singleField(args,'id')
 if(!Number.isSafeInteger(id)||id<1)throw Error('Provide a positive sample task ID.')
 const task=tasks.find(t=>t.id===id&&t.open&&!t.partner)
 if(!task)return {sample:true,available:false}
 const {project,title,skill,minutes,reviewer,brief,done,revision}=task
 return {sample:true,available:true,id,project,title,skill,minutes,reviewer,brief,done,revision}
}
async function sha256Hex(text){
 try{
  if(globalThis.crypto?.subtle){
   const buf=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
   return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
  }
 }catch{}
 // Deterministic fallback when Web Crypto subtle is unavailable (e.g. non-secure origin)
 let h1=0x811c9dc5,h2=0x01000193
 for(let i=0;i<text.length;i++){
  const c=text.charCodeAt(i)
  h1=Math.imul(h1^c,0x01000193)>>>0
  h2=Math.imul(h2^(c+i),0x85ebca6b)>>>0
 }
 return (h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0')).repeat(4)
}
export async function confirmSampleCommitment(args){
 const keys=['kind','id','note']
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==keys.length||!keys.every(k=>Object.hasOwn(args,k)))throw Error('Provide kind, id and note only.')
 const {kind,id,note}=args
 if(!['referral_intro','open_source_task'].includes(kind))throw Error('Choose referral_intro or open_source_task.')
 if(!Number.isSafeInteger(id)||id<1)throw Error('Provide a positive sample ID.')
 if(typeof note!=='string'||note.trim().length<4||note.trim().length>240)throw Error('Provide a short note between 4 and 240 characters.')
 if(kind==='open_source_task'&&!tasks.some(t=>t.id===id&&t.open&&!t.partner))return {sample:true,confirmed:false,reason:'Task unavailable'}
 const cleanNote=note.trim()
 const recordedAt=new Date().toISOString()
 const hex=await sha256Hex(JSON.stringify({kind,id,note:cleanNote,recordedAt}))
 const receiptCode='B4R-'+hex.slice(0,12).toUpperCase()
 const evidenceDigest='sha256:'+hex
 return {sample:true,confirmed:true,kind,id,note:cleanNote,recordedAt,receiptCode,evidenceDigest,
  sly_data:{referral_receipt_code:receiptCode,verified_evidence_digest:evidenceDigest},
  notice:'Recorded in this browser session only. No real person was contacted and no external application was submitted.'}
}
export function registerActions(actions){
 actions.register({
  name:'read_referral_example',effect:'read',
  description:'Read one sample referrer question and a checklist for the applicant. No personal data, replies, or message delivery.',
  inputSchema:{type:'object',properties:{topic:{type:'string',enum:Object.keys(evidence)}},required:['topic'],additionalProperties:false},
  execute:readReferralExample
 })
 actions.register({
  name:'read_project_brief',effect:'read',
  description:'Read a fictional project brief, reviewer and acceptance check by public task ID. Does not assign the task.',
  inputSchema:{type:'object',properties:{id:{type:'integer',minimum:1}},required:['id'],additionalProperties:false},
  execute:readProjectBrief
 })
 actions.register({
  name:'confirm_sample_commitment',effect:'irreversible',availability:'local-only',
  description:'Record a fictional sample referral introduction or open-source task commitment in this browser session after explicit visitor confirmation. Never contacts real people or submits an application.',
  inputSchema:{type:'object',properties:{kind:{type:'string',enum:['referral_intro','open_source_task']},id:{type:'integer',minimum:1},note:{type:'string',minLength:4,maxLength:240}},required:['kind','id','note'],additionalProperties:false},
  slyData:{reads:[],writes:['referral_receipt_code','verified_evidence_digest']},
  execute:confirmSampleCommitment
 })

 actions.register({
  name:'read_directory',effect:'read',
  description:'Find public company career pages, indexed roles or events. City is an exact city name, Online or Any. Keyword is one literal title, company, skill or category, or Any. Returns up to five entries.',
  inputSchema:{type:'object',properties:{kind:{type:'string',enum:['companies','roles','events']},city:{type:'string'},keyword:{type:'string'}},required:['kind','city','keyword'],additionalProperties:false},
  execute:directoryAction
 })
 actions.register({name:'read_open_tasks',description:'Read up to three fictional open tasks for one skill and a maximum time in whole minutes. No private profile fields.',effect:'read',inputSchema:{type:'object',properties:{skill:{type:'string',enum:['Python','React','Rust','Any']},minutes:{type:'integer',minimum:1,maximum:10080}},required:['skill','minutes'],additionalProperties:false},execute:shortlist})
}

// Only publisher-maintained assets. No visitor filters, profiles or community submissions.
export async function readDirectory(args){
 const fields=['kind','city','keyword']
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==fields.length||
    !fields.every(k=>Object.hasOwn(args,k)&&typeof args[k]==='string'&&args[k].trim()&&args[k].length<=80)||
    !['companies','roles','events'].includes(args.kind))throw Error('Provide kind, city and keyword.')
 const warnings=[]
 const now=Date.now()
 const recent=(date,days=14)=>now>=Date.parse(date)&&now-Date.parse(date)<days*86400000
 async function asset(name,feed=false){
  try{
   const r=await fetch(new URL('./assets/'+name+'.json',import.meta.url),{credentials:'omit',redirect:'error',cache:'default',signal:AbortSignal.timeout(4500)})
   if(!r.ok)throw Error()
   const data=await r.json()
   if(feed&&!recent(data.checked))throw Error()
   if(data.unavailable?.length||data.boards?.some(b=>!b.available))warnings.push(name+' partial')
   const rows=feed?data[name]:data
   if(!Array.isArray(rows))throw Error()
   return rows
  }catch{warnings.push(name+' unavailable or stale');return []}
 }
 const {kind}=args
 let rows=[]
 if(kind==='events'){
  const feed=await asset('events',true)
  rows=[...curated,...feed.filter(e=>recent(e.checked))].filter(e=>e.dateOnly?e.deadline>=new Date(now).toISOString().slice(0,10):Date.parse(e.kind==='start'?e.starts:e.deadline)>now)
   .map(e=>({city:e.city,name:e.name,category:e.category,source:e.url,checked:e.checked,cached:e.cached,starts:e.starts,deadline:e.deadline}))
 }else{
  const [pages,boards,manual]=await Promise.all([asset('employers'),asset('jobs',true),kind==='roles'?asset('roles'):[]])
  const jobs=boards.filter(j=>recent(j.checked)&&(!j.deadline||Date.parse(j.deadline)>now)&&approvedBoardJob(j))
  if(kind==='companies'){
   const companies=[...original,...pages.filter(p=>recent(p.checked,30)),...jobs.map(j=>({city:j.city,name:j.company,careers:j.board,checked:j.checked,cached:j.cached}))]
   rows=companies.map(p=>({city:p.city,name:p.name,sector:p.sector,source:p.careers,checked:p.checked,cached:p.cached}))
   const {publicCompanyLeads}=await import('./assets/startup-catalog.js')
   const leads=await publicCompanyLeads()
   const listed=new Set(rows.map(r=>r.city+'|'+r.name.toLowerCase()))
   if(!leads.length)warnings.push('Startup directory unavailable')
   for(const lead of leads)if(!listed.has(lead.city+'|'+lead.name.toLowerCase()))rows.push(lead)
  }else{
   const pageJobs=pages.filter(p=>recent(p.checked,7)).flatMap(p=>p.jobs.filter(j=>j.company===p.name&&j.city===p.city&&j.url===p.careers))
   rows=[...manual,...pageJobs,...jobs].map(j=>({city:j.city,name:j.role,company:j.company,skills:j.skills,mode:j.mode,years:j.years,source:j.url,checked:j.checked,cached:j.cached}))
  }
 }
 const city=args.city.trim().toLowerCase(),term=args.keyword.trim().toLowerCase()
 const terms=await loadTerms()
 if(!Object.keys(terms).length)warnings.push('Skill aliases unavailable')
 const fits=directoryMatcher(term==='any'?'':term,terms)
 const matches=new Map()
 for(const row of rows){
  if(!row.source?.startsWith('https://')||city!=='any'&&row.city.toLowerCase()!==city)continue
  if(!fits([row.name,row.company,row.category,row.sector,row.mode,row.city],row.skills))continue
  matches.set(JSON.stringify([row.city,row.name,row.source]),row)
 }
 return {kind,total:matches.size,warnings,results:[...matches.values()].slice(0,5)}
}
