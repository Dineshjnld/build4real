// One public catalog for the local search process and the browser worker.
// Only publisher snapshots and the existing public, read-only API routes are inputs.
import {approvedBoardJob,curated,original} from '../site-actions.js'
import {combineCompanies} from './startup-catalog.js'
import {indexedRoles} from './referral-agents.js'
import {samples} from './public-demo.js'

const day=86400000
const https=value=>typeof value==='string'&&value.startsWith('https://')
const active=(stamp,now,days=14)=>Date.parse(stamp)<=now&&now<Date.parse(stamp)+days*day
const clean=values=>[...new Set(values.filter(x=>typeof x==='string'&&x.length>0))]

export async function loadExploreData(base,demo=false,{includeDirectory=true}={}){
 const missing=[]
 async function read(path,otherwise,cacheMode='default'){
  try{
   const response=await fetch(new URL(path,base),{credentials:'omit',redirect:'error',cache:cacheMode,signal:AbortSignal.timeout(5500)})
   if(!response.ok)throw Error('Catalog unavailable')
   return await response.json()
  }catch{
   if(otherwise===undefined)throw Error('Directory unavailable')
   missing.push(path)
   return otherwise
  }
 }
 const api=name=>demo?[]:read('api/'+name,[],'no-store')
 const [directory,boards,pages,schedule,terms,hubs,companies,events,projects,catalog]=await Promise.all([
  includeDirectory?read('assets/startup-index.json'):Promise.resolve({rows:[],points:{},sources:{}}),
  read('assets/jobs.json',{}),read('assets/employers.json',[]),
  read('assets/events.json',{}),read('assets/skill-terms.json',{}),read('assets/hubs.json',{}),
  api('startups'),api('opportunities'),demo?samples().projects:api('openings'),api('referrals/catalog')
 ])
 const now=Date.now(),rows=[]
 if(includeDirectory&&(!Array.isArray(directory.rows)||!directory.rows.length))throw Error('Missing company index')
 const reviewed=pages.filter(p=>active(p.checked,now,30)&&https(p.careers)&&!p.cached)
 const boardJobs=active(boards.checked,now)?(boards.jobs||[]).filter(j=>!j.cached&&approvedBoardJob(j)):[]
 const ownJobs=reviewed.filter(p=>active(p.checked,now,7)).flatMap(p=>(p.jobs||[]).filter(j=>
  j.company===p.name&&j.city===p.city&&j.url===p.careers&&!j.cached))
 const jobs=indexedRoles([...boardJobs,...ownJobs],now)
 const pageExpiry=new Map(reviewed.map(p=>[p.careers,Date.parse(p.checked)+7*day]))
 const indexed=new Map(catalog.map(r=>[r.key,r]))
 const known=new Map(),seen=new Set()
 for(const job of jobs){
  if(seen.has(job.id))continue
  seen.add(job.id)
  const {company,city,role,id,skills,mode,years,checked,url,board}=job
  const until=Math.min(Date.parse(checked)+(board?14:7)*day,board?Date.parse(boards.checked)+14*day:pageExpiry.get(url),
   job.deadline?Date.parse(job.deadline):Infinity)
  if(!(until>now))continue
  const entry=indexed.get(id)
  const inCatalog=entry?.source===url&&Date.parse(entry.until)>now
  rows.push({kind:'jobs',id:'job:'+id,title:role,company,city,url,checked,mode,years,until,careers:board||url,
   tags:clean(skills||[]),source:job.source||'Employer website',inCatalog})
  if(board)known.set(board+'|'+city,{name:company,city,careers:board,sector:'Employer job board'})
 }
 const leads=directory.rows.map(lead=>({name:lead.name,city:lead.city,sector:lead.sector,lead,directoryOnly:true,
  careers:lead.career||lead.site||lead.profile||directory.sources[lead.sources[0]]?.[1]}))
 const employers=combineCompanies([...original,...reviewed,...known.values(),...companies],leads)
 const keys=new Set()
 for(const s of employers){
  if(!https(s.careers)||!s.name||!s.city)continue
  const key=JSON.stringify([s.name,s.city,s.careers])
  if(keys.has(key))continue
  keys.add(key)
  const d=s.lead
  rows.push({kind:'companies',id:'company:'+key,title:s.name,company:s.name,city:s.city,url:s.careers,careers:s.careers,
   tags:clean([s.sector,d?.stage,...(d?.tags||[])]),area:s.district?.area||d?.area,description:s.summary,
   site:d?.site,sector:s.sector,observed:d?.observed,checked:s.checked,source:s.directoryOnly?'Directory lead':s.reviewed?'Community listing':'Career directory',
   unverified:!!s.directoryOnly})
 }
 const imported=active(schedule.checked,now)?(schedule.events||[]).filter(e=>active(e.checked||schedule.checked,now)&&
  !e.cached&&/^https:\/\/([a-z0-9-]+\.devpost\.com\/|codeforces\.com\/contest\/\d+)$/.test(e.url)):[]
 const uniqueEvents=new Map([...events,...imported,...curated].map(e=>[e.url,e]))
 const feedEvents=new Set(imported)
 for(const e of uniqueEvents.values()){
  const at=e.kind==='start'?e.starts:e.deadline
  let until=Date.parse(at)+(e.dateOnly?day:0)
  if(feedEvents.has(e))until=Math.min(until,Date.parse(e.checked||schedule.checked)+14*day,Date.parse(schedule.checked)+14*day)
  if(!https(e.url)||!(until>now))continue
  rows.push({kind:'events',id:'event:'+e.url,title:e.name,company:e.organizer,city:e.city,url:e.url,
   tags:clean([e.category,...(e.themes||[])]),at,until,dateOnly:e.dateOnly,when:e.kind==='start'?'Starts':'Closes',
   checked:e.checked,source:e.source||'Organizer',mode:e.city==='Online'?'Online':'In person'})
 }
 for(const p of projects){
  if(!p.id||!p.name)continue
  rows.push({kind:'projects',id:'project:'+p.id,title:p.name,company:p.owner,city:p.hub||'Unspecified',
   url:'#projects/'+encodeURIComponent(p.id),tags:clean([p.skill]),minutes:p.minutes,description:p.task||p.brief,
   source:demo?'Sample project':'Community project'})
 }
 return {rows,terms,points:{...hubs,...directory.points},asOf:now,
  partial:missing.length>0||!active(boards.checked,now)||!active(schedule.checked,now)}
}
