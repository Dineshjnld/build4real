// Pure query engine. An index belongs to a single immutable catalog snapshot.
// Browser and server both use the same vocabulary, constraints and match evidence.
import {nation,cityAliases} from './geo.js'
const kinds=['jobs','companies','events','projects']
const modes=['Remote','On-site','Hybrid','Online','In person']
const day=86400000
const words=value=>String(value??'').normalize('NFKC').toLowerCase()
 .replace(/\b(front|back)[ -]end\b/g,'$1end').replace(/\bfull[ -]stack\b/g,'fullstack')
 .replace(/\bon[ -]site\b/g,'onsite').replace(/\b(work(ing)? from home|fully remote)\b/g,'remote')
 .replace(/\b(machine learning|power bi|react native|tailwind css|rest apis?)\b/g,m=>m.replace(' ',''))
 .replace(/\b(united states|united kingdom|south africa)\b/g,m=>m.replace(' ',''))
 .replace(/\bin[- ]person\b/g,'inperson').replace(/\b(artificial intelligence)\b/g,'ai')
 .replace(/\b(no experience|new grad)\b/g,'entrylevel').replace(/\b(next|this) week\b/g,'7 days')
 .replace(/\b(next|this) month\b/g,'30 days').replace(/\b(one|two|three) (?=hours?|years?|weeks?|days?)/g,(_,n)=>({one:'1 ',two:'2 ',three:'3 '})[n])
 .replace(/\bentry[ -]level\b/g,'entrylevel').match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*(?:\+\+|#)?/gu)||[]
const ignore=new Set(('i im am m a an the to on in at near for or and of as please can you could do with me my us from by based '+
 'want need would like looking search find show give list get see available some any now current new today latest browse around across '+
 'opportunity opportunities there is are that which where who for have has using uses skill skills experience experienced open '+
 'worldwide anywhere only this next within up under less than days day weeks week hours hour minutes minute years year yrs yr '+
 'prefer preferred also it fit match matches about including based nearby close best top help work currently openings vacancy vacancies').split(' '))
const synonyms={developers:'developer',dev:'developer',designers:'designer',engineers:'engineer',analysts:'analyst',
 scientists:'scientist',devs:'developer',hackathons:'hackathon',contests:'competition',
 contest:'competition',competitions:'competition',internships:'intern',internship:'intern',interns:'intern',managers:'manager',
 sr:'senior',jr:'junior',remotely:'remote','react.js':'react',k8s:'kubernetes',wfh:'remote',fresher:'entrylevel',freshers:'entrylevel',virtual:'online',
 conferences:'conference',meetups:'meetup',workshops:'workshop',grants:'grant',fellowships:'fellowship',restapis:'restapi'}
const types={job:'jobs',jobs:'jobs',roles:'jobs',role:'jobs',positions:'jobs',position:'jobs',openings:'jobs',career:'jobs',careers:'jobs',
 company:'companies',companies:'companies',startup:'companies',startups:'companies',employer:'companies',employers:'companies',
 projects:'projects',project:'projects',tasks:'projects',task:'projects',volunteer:'projects',events:'events',event:'events'}
const countries={india:'IN',indian:'IN',usa:'US',unitedstates:'US',uk:'GB',unitedkingdom:'GB',canada:'CA',southafrica:'ZA',australia:'AU',germany:'DE'}
const countryNames={IN:'India',US:'United States',GB:'United Kingdom',CA:'Canada',ZA:'South Africa',AU:'Australia',DE:'Germany'}
const formats={remote:'Remote',onsite:'On-site',hybrid:'Hybrid',online:'Online',inperson:'In person'}
const entry=/\b(junior|jr|trainee|entry[ -]level|intern(ship)?|fresher|graduate|apprentice)\b/i
const own=(obj,key)=>Object.hasOwn(obj,key)?obj[key]:undefined
const knownKey=r=>JSON.stringify([r.company,r.city,r.careers])
const hasMode=(r,mode)=>mode==='Online'?r.city==='Online':r.mode===mode

export function validSearch(body){
 if(!body||typeof body!=='object'||Array.isArray(body))return false
 const {q='',kind='',city='',mode='',sort='relevance',offset=0}=body
 return Object.keys(body).every(key=>['q','kind','city','mode','sort','offset'].includes(key))&&
  typeof q==='string'&&q.length<=240&&typeof city==='string'&&city.length<=180&&
  (kind===''||kinds.includes(kind))&&(mode===''||modes.includes(mode))&&['relevance','recent','name'].includes(sort)&&
  Number.isSafeInteger(offset)&&offset>=0&&offset<=50000
}

function interpret(request,places,canonical,display){
 const input=words(request.q),filters=new Map()
 let kind='',negate=false,hiring=false,companies=false,joinNext=false,group=0
 function add(field,value,label=value){
  const key=field+':'+value
  filters.set(key,{key,field,value,label,...(field==='term'?{group}:{})})
 }
 for(let i=0;i<input.length;i++){
  const token=input[i],next=input[i+1]||''
  if(token==='no'||token==='not'||token==='excluding'||token==='without'||token==='except'){negate=true;continue}
  let city
  for(let n=Math.min(4,input.length-i);n>0;n--){
   city=places.get(input.slice(i,i+n).join(' '))
   if(city){i+=n-1;break}
  }
  if(city){
   add(negate?'notCity':'city',city,negate?'Not '+city:city)
   negate=false;continue
  }
  if(own(countries,token)){
   add(negate?'notCountry':'country',countries[token],(negate?'Not ':'')+countryNames[countries[token]])
   negate=false;continue
  }
  const type=own(types,token)
  if(type){kind=type;companies||=kind==='companies';continue}
  if(token==='hiring'){hiring=true;continue}
  if(/^\d{1,3}$/.test(token)){
   const value=Number(token)
   if(/^(years?|yrs?)$/.test(next)){add('years',value,value+' yrs experience');kind||='jobs';i++;continue}
   if(/^(days?|weeks?)$/.test(next)){
    const count=value*(next.startsWith('week')?7:1)
    add('days',count,'Next '+count+' days');kind||='events';i++;continue
   }
   if(/^(hours?|hrs?|minutes?|mins?)$/.test(next)){
    const minutes=value*(next.startsWith('h')?60:1)-Number(input[i-1]==='under'||input[i-1]==='than')
    add('minutes',minutes,'Up to '+minutes+' min');kind||='projects';i++;continue
   }
  }
  const word=canonical(token)
  if(word==='entrylevel'){add('entry',true,'Entry level');kind||='jobs';continue}
  const mode=own(formats,word)
  if(mode){
   add(negate?'notMode':'mode',mode,negate?'Not '+mode:mode)
   negate=false;continue
  }
  if(token==='or'&&group&&!places.has(next)&&!own(countries,next)&&!own(formats,canonical(next))&&!own(types,next))joinNext=true
  if(ignore.has(token))continue
  if(['hackathon','competition','workshop','meetup','conference','fellowship','grant'].includes(word))kind||='events'
  if(['intern','engineer','developer','analyst','designer'].includes(word))kind||='jobs'
  const field=negate?'exclude':'term'
  if(!negate&&!joinNext)group++
  add(field,word,(negate?'Without ':'')+(display.get(word)||token))
  joinNext=false;negate=false
 }
 // A new place or format written in the question overrides the picker default.
 const has=field=>[...filters.values()].some(f=>f.field===field)
 if(request.city&&!has('city')&&!has('country')&&!has('notCity'))add('city',request.city)
 if(request.mode&&!has('mode')&&!has('notMode'))add('mode',request.mode)
 kind=request.kind||(hiring&&companies?'companies':kind)||(hiring?'jobs':'')
 // Category tabs change the displayed bucket, not how hiring is matched.
 if(hiring)add('hiring',true,'With indexed jobs')
 return {kind,filters:[...filters.values()]}
}

// Suggest a correction only on a miss. Never silently relax a user's filters.
function similar(a,b){
 if(a.length<4||Math.abs(a.length-b.length)>1)return false
 let i=0
 while(a[i]===b[i]&&i<a.length)i++
 if(a.length===b.length)return a.slice(i+1)===b.slice(i+1)||
  (a[i+1]===b[i]&&a[i]===b[i+1]&&a.slice(i+2)===b.slice(i+2))
 return a.length>b.length?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i)
}

export function buildExplorer({rows,terms={},points={},asOf=Date.now(),partial=false}){
 const aliases=new Map(Object.entries(synonyms)),display=new Map()
 for(const [alias,skill] of Object.entries(terms)){
  const target=words(skill)
  if(target.length===1&&words(alias).length===1){
   aliases.set(words(alias)[0],target[0]);display.set(target[0],skill)
  }
 }
 const canonical=word=>aliases.get(word)||word
 const places=new Map(),postings=new Map(),cities=new Map(),employers=new Map()
 const fields=['Title','Organization','Skill or topic','Description']
 const weights=[8,6,7,2]
 for(const [id,row] of rows.entries()){
  if(row.city&&row.city!=='Online'&&row.city!=='Unspecified'){
   places.set(words(row.city).join(' '),row.city)
   if(!cities.has(row.city))cities.set(row.city,{name:row.city,point:points[row.city],companies:0})
   if(row.kind==='companies')cities.get(row.city).companies++
  }
  if(row.kind==='companies'&&!row.unverified&&row.source!=='Community listing')employers.set(knownKey(row),row)
  const values=[row.title,row.company,row.tags.join(' '),[row.area,row.description].filter(Boolean).join(' ')]
  for(const [field,value] of values.entries())for(const word of new Set(words(value).map(canonical))){
   if(!postings.has(word))postings.set(word,new Map())
   const hits=postings.get(word)
   if(!hits.has(id)||weights[field]>weights[hits.get(id)])hits.set(id,field)
  }
 }
 for(const [alias,city] of Object.entries(cityAliases)){
  if(cities.has(city))places.set(alias,city)
 }
 const options=[...cities.keys()].sort((a,b)=>a.localeCompare(b))
 const vocabulary=[...new Set([...places.keys(),...aliases.keys(),...postings.keys()])].filter(t=>places.has(t)||postings.has(canonical(t)))
 const completions=[...places.keys(),...display.keys(),...postings.keys()].filter(t=>places.has(t)||postings.has(t))
 const active=(row,now)=>!row.until||row.until>now
 function search(request={},now=Date.now()){
  if(!validSearch(request))throw TypeError('Invalid discovery search')
  const {sort='relevance',offset=0}=request
  const parsed=interpret(request,places,canonical,display)
  const totals={jobs:0,companies:0,events:0,projects:0},locations=new Map(),openings=new Map()
  for(const row of rows)if(active(row,now)){
   totals[row.kind]++
   if(row.kind==='jobs'){
    locations.set(row.city,(locations.get(row.city)||0)+1)
    openings.set(knownKey(row),(openings.get(knownKey(row))||0)+1)
   }
  }
  const hubs=[...cities.values()].map(c=>({...c,jobs:locations.get(c.name)||0})).filter(c=>c.companies||c.jobs)
   .sort((a,b)=>b.jobs-a.jobs||b.companies-a.companies)
  const group=field=>parsed.filters.filter(f=>f.field===field)
  const positive=group('term').map(f=>({...f,hits:postings.get(f.value)||new Map()}))
  const groups=new Map()
  for(const f of positive){
   if(!groups.has(f.group))groups.set(f.group,new Set())
   for(const id of f.hits.keys())groups.get(f.group).add(id)
  }
  const required=[...groups.values()].sort((a,b)=>a.size-b.size)
  const excluded=group('exclude'),citiesWanted=group('city'),arrangements=group('mode')
  const countriesWanted=group('country')
  const hiring=group('hiring').length>0
  const conditions=parsed.filters.filter(f=>!['term','city','mode','exclude','country','hiring'].includes(f.field))
  const buckets={jobs:[],events:[],companies:[],projects:[]}
  const candidates=required[0]||rows.keys()
  for(const id of candidates){
   const r=rows[id]
   if(!active(r,now)||hiring&&r.kind!=='jobs'||citiesWanted.length&&!citiesWanted.some(f=>r.city===f.value)||
      countriesWanted.length&&!countriesWanted.some(f=>nation(r.city)===f.value)||arrangements.length&&!arrangements.some(f=>hasMode(r,f.value))||
      excluded.some(f=>postings.get(f.value)?.has(id))||required.some(ids=>!ids.has(id)))continue
   if(!conditions.every(({field,value})=>{
    switch(field){
     case 'notCity':return value!==r.city
     case 'notCountry':return value!==nation(r.city)
     case 'notMode':return !!r.mode&&!hasMode(r,value)
     case 'entry':return r.kind==='jobs'&&(r.years?r.years[0]===0:entry.test(r.title))
     case 'years':return r.years&&r.years[0]<=value&&(r.years[1]==null||r.years[1]>=value)
     case 'days':return r.at&&Date.parse(r.at)<=now+value*day
     case 'minutes':return r.minutes>0&&r.minutes<=value
     default:return false
    }
   }))continue
   const why=[]
   // Small tie-breaker for regional relevance and postings that document their requirements.
   let score=r.kind==='jobs'
    ? (0.15*Number(!citiesWanted.length&&!countriesWanted.length&&nation(r.city)==='IN'))
      +.03*Number(!!r.years)+.02*Number(!!r.mode)+.01*Number(r.tags.length>0)
    : 0
   for(const filter of positive){
    const field=filter.hits.get(id)
    if(field===undefined)continue
    // Give exact title/skill mentions and rarer words more weight.
    score+=weights[field]*Math.log(1+rows.length/filter.hits.size)
    why.push(fields[field]+': '+filter.label)
   }
   if(citiesWanted.length||countriesWanted.length)why.push('Location: '+r.city)
   if(arrangements.length)why.push('Work mode: '+r.mode)
   if(conditions.some(f=>f.field==='years'||f.field==='entry'))why.push(r.years?'Listed experience range':'Entry-level title')
   if(conditions.some(f=>f.field==='days'))why.push('Within the requested dates')
   if(conditions.some(f=>f.field==='minutes'))why.push('Fits your time limit')
   const jobs=r.kind==='companies'?openings.get(knownKey(r))||0:0
   buckets[r.kind].push({r,score,why,jobs})
  }
  if(hiring){
   // Multiple terms must occur on the same posting, never two unrelated jobs.
   const matched=new Map()
   for(const {r,score,why} of buckets.jobs){
    const company=employers.get(knownKey(r))
    if(!company)continue
    const prior=matched.get(company)
    if(!prior||score>prior.score)matched.set(company,{r:company,score,why:['Opening: '+r.title,...why],jobs:(prior?.jobs||0)+1})
    else prior.jobs++
   }
   buckets.companies=[...matched.values()]
  }
  const counts=Object.fromEntries(kinds.map(kind=>[kind,buckets[kind].length]))
  const kind=parsed.kind||kinds.find(k=>counts[k])||'jobs'
  const results=buckets[kind]
  const newest=(a,b)=>(Date.parse(b.r.checked)||0)-(Date.parse(a.r.checked)||0)
  results.sort((a,b)=>{
   if(sort==='name')return a.r.title.localeCompare(b.r.title)
   if(sort==='recent')return newest(a,b)
   return b.score-a.score||b.jobs-a.jobs||(kind==='events'?Date.parse(a.r.at)-Date.parse(b.r.at):newest(a,b))
  })
  // Interleave employers only within equal relevance bands.
  if(kind==='jobs'&&sort==='relevance'){
   const shown=new Map()
   for(const item of results){
    item.position=shown.get(item.r.company)||0
    shown.set(item.r.company,item.position+1)
   }
   results.sort((a,b)=>b.score-a.score||a.position-b.position)
  }
  const items=results.slice(offset,offset+12).map(({r,why,jobs})=>({...r,why,jobs}))
  const miss=positive.find(f=>!f.hits.size)
  const correction=!results.length&&miss?vocabulary.find(term=>canonical(term)!==miss.value&&similar(miss.value,term)):null
  const complete=!results.length&&miss&&miss.value.length>=2?completions.find(term=>term.startsWith(miss.value)&&term!==miss.value):null
  const alternative=correction||complete
  const suggestion=alternative?words(request.q).map(token=>canonical(token)===miss.value?places.get(alternative)||display.get(alternative)||alternative:token).join(' '):''
  return {kind,counts,items,filters:parsed.filters,suggestion,offset,asOf,partial,
   next:offset+items.length<results.length?offset+items.length:null,
   summary:{...totals,locations:hubs.length,hubs,cities:options}}
 }
 return {search,size:rows.length,asOf}
}
