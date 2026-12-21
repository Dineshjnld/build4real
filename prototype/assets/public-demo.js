import {tasks} from '../board.js'
import {km} from './geo.js'

export const publicDemo=globalThis.document?.documentElement.hasAttribute('data-public-demo')===true

// Derive the public examples from the same fictional board as the browser tools.
export function samples(){
 const projects=tasks.filter(t=>t.open&&!t.partner).map(t=>({
  ...t,id:String(t.id),owner:t.reviewer,task:t.title,name:t.project+' · Sample',
  stage:'open',hub:'Online',mine:false,requests:[],updates:[]
 }))
 const builders=Array.from(new Set(projects.map(p=>p.owner)),alias=>({
  alias,skills:[...new Set(projects.filter(p=>p.owner===alias).map(p=>p.skill))].join(', '),
  availability:'Sample reviewer'
 }))
 return {projects,builders,profile:null,submissions:[]}
}

export function directoryPlaces(catalog,nation,{term='',country,lat,lon,lng}){
 const q=term.trim().toLowerCase().replace(/^bangalore$/,'bengaluru').replace(/^vizag$/,'visakhapatnam')
 const point={lat,lon:lon??lng}
 const nearby=Number.isFinite(lat)&&Number.isFinite(point.lon)
 const places=[]
 for(const [name,pair] of Object.entries(catalog)){
  const code=nation(name)
  if((country&&code!==country)||!Array.isArray(pair)||!name.toLowerCase().includes(q))continue
  const p={name,lon:pair[0],lat:pair[1],country:code,id:places.length+1}
  if(nearby){
   const d=km(point,pair)
   if(d>100)continue
   p.km=Math.round(d*100)/100
  }
  places.push(p)
 }
 if(nearby)places.sort((a,b)=>a.km-b.km)
 return places.slice(0,10)
}

export function browserBrief(text,skills,categories,catalog){
 const q=text.toLowerCase().replace(/\bbangalore\b/g,'bengaluru').replace(/\bvizag\b/g,'visakhapatnam')
 const words=' '+q.replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
 const cities=Object.keys(catalog).filter(c=>words.includes(' '+c.toLowerCase()+' '))
 const category=categories.find(c=>words.includes(' '+c.toLowerCase()+' ')||words.includes(' '+c.toLowerCase()+'s '))||''
 const minutes=Number(q.match(/\b(\d+)\s*(?:min|minute)s?\b/)?.[1]||0)+60*Number(q.match(/\b(\d+)\s*(?:h|hr|hour)s?\b/)?.[1]||0)
 const days=Number(q.match(/\b(\d+)\s*days?\b/)?.[1]||0)
 const years=Number(q.match(/\b(\d+)\s*(?:yoe|years?)\b/)?.[1]??-1)
 const mode=/\b(online|virtual)\b/.test(q)?'online':/\bin[- ]person\b/.test(q)?'in person':'any'
 const kinds=[]
 if(/\b(roles?|jobs?|hiring|work)\b/.test(q))kinds.push('roles')
 if((category&&category!=='Job')||/\bevents?\b/.test(q))kinds.push('events')
 if(/\b(projects?|tasks?|volunteer)\b/.test(q))kinds.push('projects')
 if(cities.length>1||!(cities.length||skills.length||kinds.length||days||minutes||years>=0||mode!=='any'))return null
 return {city:cities[0]||'',skills,category:category==='Job'?'':category,minutes,days,years,mode,
  ...(kinds.length?{kinds}:{}),...(/\bremote\b/.test(q)?{workMode:'Remote'}:{})}
}
