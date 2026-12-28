import {compareFacts} from './compare-facts.js'
import {bookmark} from './plan.js'
import {indexedIcon,companyIcon} from './company-icon.js'
import {cityPhoto} from './place-labels.js'
import {installCityPicker} from './city-picker.js'
import {renderHorizon} from './city-horizon.js'
import {installComparison,experienceText} from './job-comparison.js'

const $=id=>document.getElementById(id)
const number=n=>n.toLocaleString('en-IN')
const labels={jobs:'job',companies:'company',events:'event',projects:'project'}
const fmt=(n,kind)=>number(n)+' '+(n===1?labels[kind]:kind)
const featured=['Hyderabad','Bengaluru','Gurugram','Pune','Mumbai','Delhi','Nellore','Tirupati','Kakinada','Chennai','Jaipur']
const coverImages=new Set(['bengaluru','chennai','delhi','gurugram','hyderabad','hyderabad-skyline','jaipur','mumbai','pune'])
const cover=city=>{const slug=city.toLowerCase();return new URL('cities/'+(coverImages.has(slug)?slug+'-cover':slug)+'.webp',import.meta.url).href}
const shortDate=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function el(tag,value,cls){
 const item=document.createElement(tag)
 if(value!=null)item.textContent=value
 if(cls)item.className=cls
 return item
}
function button(value,run,cls){
 const item=el('button',value,cls)
 item.type='button';item.onclick=run
 return item
}

// Never send a hosted visitor's search to a loopback process. The public demo
// builds the same index off the main thread, as does a local install without Node.
export function searchClient(demo,privateSearch=false){
 let worker,sequence=0,retryAfter=0
 function local(request,signal){
  worker??=new Worker(new URL('./explore-worker.js',import.meta.url),{type:'module'})
  const id=++sequence
  return new Promise((resolve,reject)=>{
   const events=new AbortController()
   const finish=(fn,value)=>{events.abort();fn(value)}
   signal.addEventListener('abort',()=>finish(reject,signal.reason),{signal:events.signal})
   worker.addEventListener('message',({data})=>{
    if(id!==data.id)return
    if(data.error)finish(reject,Error('Catalog not available'))
    else finish(resolve,{...data.result,local:true})
   },{signal:events.signal})
   worker.addEventListener('error',()=>{
    worker?.terminate();worker=null;finish(reject,Error('Search unavailable'))
   },{signal:events.signal})
   worker.postMessage({id,request,demo})
  })
 }
 return async(request,signal)=>{
  if(!privateSearch&&!demo&&location.origin==='http://127.0.0.1:8746'&&Date.now()>=retryAfter){
   try{
    const reply=await fetch('http://127.0.0.1:8749/search',{method:'POST',body:JSON.stringify(request),
     signal:AbortSignal.any([signal,AbortSignal.timeout(3200)]),credentials:'omit',redirect:'error'})
    if(!reply.ok)throw Error('Service unavailable')
    return await reply.json()
   }catch(err){
    if(signal.aborted)throw err
    retryAfter=Date.now()+30000
   }
  }
  return local(request,signal)
 }
}

function mark(row){
 const icon=el('span',null,'listing-mark')
 icon.setAttribute('aria-hidden','true')
 if(row.kind==='events'||row.kind==='projects')return icon
 const initials=row.company.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()
 icon.textContent=initials
 // Keep a company's initials recognisable as the results are sorted or filtered.
 if(initials)icon.dataset.tone=['blue','leaf','ink','clay'][initials.codePointAt(0)%4]
 if(row.kind==='companies'&&row.site&&row.unverified)return companyIcon({city:row.city,lead:{site:row.site}},icon)
 return indexedIcon(row.company,icon)
}

function saveButton(row){
 const kind=labels[row.kind]
 const detail=row.kind==='companies'?[row.city,row.sector,row.unverified?'Directory lead · Unverified':'']:
  row.kind==='events'?[row.tags[0],row.city,shortDate(row.at)]:[row.company,row.city,row.checked?'Checked '+shortDate(row.checked):row.source]
 return bookmark({kind,title:row.title,city:row.city,url:row.url,detail:detail.filter(Boolean).join(' · ')})
}

function meta(row){
 const line=el('div',null,'listing-meta')
 const location=el('span',row.city,'listing-city')
 line.append(location)
 if(row.mode&&row.mode!==row.city)line.append(el('span',row.mode,'listing-mode'))
 if(row.at)line.append(el('span',row.when+' '+shortDate(row.at)))
 if(row.minutes)line.append(el('span',row.minutes+' min'))
 if(row.kind==='companies')line.append(el('span',row.jobs?fmt(row.jobs,'jobs'):row.source))
 return line
}
function tags(row,limit){
 const list=el('div',null,'listing-tags')
 const values=row.kind==='companies'?row.tags.filter(t=>t!==row.sector&&t.toLowerCase()!=='unknown'):row.tags
 for(const name of values.slice(0,limit))list.append(el('span',name))
 if(values.length>limit){
  const rest=el('span','+'+(values.length-limit),'listing-rest')
  rest.title=values.slice(limit).join(', ')
  list.append(rest)
 }
 return list
}
function employerLine(row){
 const label=el('span',null,'listing-employer')
 const origin=el('span',null,'listing-source')
 if(row.source)origin.append(el('span',row.source))
 if(row.checked){
  const date=el('time','Checked '+new Date(row.checked).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'}))
  date.dateTime=row.checked
  date.title='Checked '+shortDate(row.checked)
  origin.append(date)
 }
 label.append(el('span',row.company),origin)
 return label
}
function listing(row,onOpen,compare){
 const card=el('article',null,'listing-card')
 card.dataset.kind=row.kind
 const job=row.kind==='jobs'
 const identity=el('div',null,'listing-identity')
 const name=row.kind==='companies'?row.sector||'Company':row.company
 identity.append(mark(row),job?employerLine(row):el('span',name))
 const open=()=>onOpen(row)
 const title=button(row.title,open,'listing-title')
 title.setAttribute('aria-haspopup','dialog')
 const heading=el('h3');heading.append(title)
 const info=meta(row)
 if(job&&row.years)info.append(el('span',experienceText(row.years),'listing-experience'))
 const foot=el('div',null,'listing-foot')
 if(job)foot.append(compare.toggle(row))
 else{
  const reason=row.why.find(match=>match!=='Location: '+row.city)
  const text=reason||(row.checked?'Checked '+shortDate(row.checked):row.source)
  if(row.kind!=='companies'||row.jobs||text!==row.source)foot.append(el('span',text))
 }
 const details=button('View details',open,'listing-open')
 details.setAttribute('aria-haspopup','dialog')
 details.setAttribute('aria-description',job?row.title+' at '+name:row.title)
 foot.append(details)
 card.append(identity,heading,info,tags(row,3),foot,saveButton(row))
 return card
}
function showDetails(row,context){
 const drawer=$('listing-drawer')
 drawer.dataset.kind=row.kind
 const heading=el('form');heading.method='dialog'
 const close=el('button',null,'explore-close');close.setAttribute('aria-label','Close details')
 heading.append(el('span',labels[row.kind]+' details'),close)
 const identity=el('div',null,'listing-identity')
 identity.append(mark(row),el('span',row.kind==='companies'?row.sector||'Company':row.company),saveButton(row))
 const title=el('h2',row.title);title.id='listing-title'
 drawer.replaceChildren(heading,identity,title,meta(row),tags(row,row.tags.length))
 if(row.description)drawer.append(el('p',row.description))
 if(row.why.length){
  const box=el('section',null,'listing-why'),reasons=el('ul')
  for(const line of row.why)reasons.append(el('li',line))
  box.append(el('h3','Why this matched'),reasons)
  drawer.append(box)
 }
 const facts=el('dl')
 const fact=(label,value)=>{if(value)facts.append(el('dt',label),el('dd',value))}
 fact('Source',row.source)
 if(row.checked||row.observed)fact(row.checked?'Checked':'Observed',shortDate(row.checked||row.observed))
 if(row.area)fact('Approximate area',row.area)
 if(row.kind==='jobs'){
  fact('Experience',experienceText(row.years))
  if(!row.mode)fact('Work format','Not listed')
  if(row.inCatalog)fact('Referral catalog','Indexed role · offer required')
 }
 if(row.kind==='events')fact(row.when,row.dateOnly?shortDate(row.at)+' · confirm the time with the organizer':new Date(row.at).toLocaleString())
 drawer.append(facts)
 if(row.kind==='events')drawer.append(el('p','Eligibility, team size, fees and prizes are unconfirmed. Check the organizer’s rules before registering.'))
 if(row.kind==='jobs'||row.kind==='projects'){
  const box=el('fieldset',null,'fit-check')
  box.append(el('legend','Compare your experience'),el('small','Local only · Clears when you close this listing. Tags indicate overlap, not mandatory requirements.'))
  const input=(label,type)=>{
   const wrap=el('label',label),field=el('input')
   field.type=type
   if(type==='number'){field.min='0';field.max='100';field.step='any'}
   else field.maxLength=400
   wrap.append(field);box.append(wrap)
   return field
  }
  const skills=input('Your skills, separated by commas','text')
  const years=row.kind==='jobs'?input('Years of relevant experience','number'):null
  const result=el('output')
  box.append(result)
  const update=()=>{result.textContent=compareFacts(row,skills.value,years?.value||'')}
  box.oninput=update
  update()
  drawer.append(box)
 }
 const actions=el('div',null,'listing-actions')
 const source=el('a',({jobs:'View opening',companies:'Visit source',events:'View event',projects:'View project'})[row.kind])
 if(row.kind==='projects'){
  source.href=row.url;source.onclick=()=>drawer.close()
 }else{
  source.href=row.url;source.target='_blank';source.rel='noopener noreferrer'
 }
 actions.append(source)
 if(row.kind==='events'){
  const team=el('details',null,'fit-check')
  team.append(el('summary','Prepare a team invitation'))
  const role=el('input')
  role.placeholder='Role or skill needed'
  role.setAttribute('aria-label',role.placeholder)
  role.maxLength=80
  const draft=el('textarea')
  draft.rows=5
  draft.setAttribute('aria-label','Editable invitation draft')
  const prepare=button('Draft locally',()=>{
   draft.value='Would you like to team up for '+row.title+'? I’m looking for '+(role.value.trim()||'a teammate')+'. Let’s check eligibility, team size and availability together before registering. '+row.url
   draft.focus()
  })
  team.append(el('p','Private draft only. No invitation or registration is sent.'),role,prepare,draft)
  const people=el('a',context.demo?'Explore sample teammates':'Find teammates')
  people.href='#builders'
  people.onclick=()=>drawer.close()
  team.append(people)
  if(!context.demo)team.append(button('Create private team',()=>{drawer.close();context.group(row)}))
  if(!context.demo)team.append(button('Prepare a project opening',()=>{drawer.close();context.team(row)}))
  drawer.append(team)
 }
 if(row.kind==='companies')actions.append(button('Company profile',()=>{drawer.close();context.profile(row)}))
 if(['companies','jobs'].includes(row.kind))actions.append(button('Explore referrals',()=>{drawer.close();context.refer(row.company,row.city)}))
 if(!['Online','Unspecified'].includes(row.city))actions.append(button('Map '+row.city,()=>{drawer.close();context.map(row.city)}))
 drawer.append(actions)
 if(row.unverified)drawer.append(el('small','Directory leads are unverified. Check the company website for openings.'))
 if(row.kind==='jobs')drawer.append(el('small','Confirm availability with the employer. An indexed job does not guarantee a referral.'))
 drawer.showModal();drawer.scrollTop=0
}

function typeahead(query,search,getResult,submit,selectCity){
 const list=$('explore-suggestions')
 let timer,preview,index=-1
 function close(){
  clearTimeout(timer);preview?.abort();index=-1
  list.hidden=true;list.replaceChildren()
  query.setAttribute('aria-expanded','false');query.removeAttribute('aria-activedescendant')
 }
 function place(){
  if(list.hidden)return
  const field=query.form.getBoundingClientRect(),host=$('home').getBoundingClientRect()
  list.style.left=(field.left-host.left)+'px';list.style.top=(field.bottom-host.top+9)+'px'
  list.style.width=field.width+'px'
 }
 function option(title,note,action,kind){
  const item=el('div',null,'suggestion')
  item.id='search-option-'+list.childElementCount;item.dataset.kind=kind
  item.setAttribute('role','option');item.setAttribute('aria-selected','false')
  item.append(el('span',title),el('small',note))
  item.onmousedown=e=>e.preventDefault()
  item.onclick=()=>{close();action()}
  list.append(item)
 }
 async function suggest(value){
  preview=new AbortController()
  const {signal}=preview
  try{
   const response=await search({q:value},signal)
   if(signal.aborted||document.activeElement!==query||query.value.trim()!==value)return
   const matches=response.counts[response.kind]
   if(matches)option(value,fmt(matches,response.kind),()=>submit(value),'search')
   if(!matches&&response.suggestion)option(response.suggestion,'Did you mean?',()=>submit(response.suggestion),'retry')
   const places=getResult()?.summary.hubs||response.summary.hubs
   for(const h of places.filter(h=>h.name.toLowerCase().startsWith(value.toLowerCase())).slice(0,2)){
    option(h.name,fmt(h.jobs,'jobs')+' · '+fmt(h.companies,'companies'),()=>selectCity(h.name),'city')
   }
   for(const [kind,total] of Object.entries(response.counts)){
    if(kind!==response.kind&&total)option('Search '+kind,fmt(total,kind),()=>submit(value,kind),kind)
   }
   if(!list.childElementCount)option(value,'Search all',()=>submit(value),'search')
   if(list.childElementCount){
    list.hidden=false;query.setAttribute('aria-expanded','true');place()
   }
  }catch{if(!signal.aborted)close()}
 }
 query.addEventListener('input',e=>{
  close()
  const value=query.value.trim()
  if(value.length>=2&&!e.isComposing)timer=setTimeout(()=>suggest(value),220)
 })
 query.addEventListener('keydown',e=>{
  if(e.isComposing||list.hidden)return
  if(e.key==='Escape'){e.preventDefault();close()}
  if(e.key==='Enter'&&index>=0){e.preventDefault();list.children[index].click()}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   e.preventDefault()
   const length=list.childElementCount
   index=index<0?(e.key==='ArrowUp'?length-1:0):(index+(e.key==='ArrowDown'?1:-1)+length)%length
   for(const [i,option] of [...list.children].entries())option.setAttribute('aria-selected',String(i===index))
   query.setAttribute('aria-activedescendant',list.children[index].id)
   list.children[index].scrollIntoView({block:'nearest'})
  }
 })
 query.addEventListener('blur',close)
 window.addEventListener('resize',place)
 return close
}

export function installExplorer(context){
 const search=searchClient(context.demo),query=$('explore-query'),grid=$('explore-grid'),strip=$('hub-strip')
 const example=query.placeholder
 const root=$('home'),status=$('explore-status'),options=$('explore-options')
 const tabs=[...$('explore-tabs').querySelectorAll('button')]
 const empty=()=>({q:'',kind:'',city:'',mode:'',sort:'relevance'})
 let request=empty(),controller,result,active=false,loadedAt=0,galleryKey=''
 const filtered=()=>!!(request.q||request.city||request.mode)
 const display=row=>showDetails(row,context)
 const withScope=params=>({...params,city:request.city,mode:request.mode})
 const closeSuggestions=typeahead(query,(params,signal)=>search(withScope(params),signal),()=>result,submit,citySearch)
 const compare=installComparison({mark,saveButton,shortDate})
 const mapLink=root.querySelector('.open-atlas')
 const layoutControls=root.querySelectorAll('.listing-layout button')
 function setLayout(layout){
  grid.dataset.layout=layout==='list'?'list':'grid'
  for(const control of layoutControls)control.setAttribute('aria-pressed',String(control.dataset.layout===grid.dataset.layout))
 }
 let savedLayout
 try{savedLayout=localStorage.getItem('b4r.results.layout')}catch{}
 setLayout(savedLayout)
 for(const control of layoutControls)control.onclick=()=>{
  setLayout(control.dataset.layout)
  try{localStorage.setItem('b4r.results.layout',grid.dataset.layout)}catch{}
 }
 function citySearch(city){
  request={...empty(),city};query.value='';run()
 }
 function arrows(){
  $('hub-prev').disabled=strip.scrollLeft<2
  $('hub-next').disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2
 }
 for(const [id,direction] of [['hub-prev',-1],['hub-next',1]])$(id).onclick=()=>{
  const [a,b]=strip.children
  if(!b)return
  strip.scrollBy({left:direction*(b.offsetLeft-a.offsetLeft)*Math.max(1,Math.floor(strip.clientWidth/(b.offsetLeft-a.offsetLeft))),
   behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 strip.addEventListener('scroll',arrows,{passive:true})
 new ResizeObserver(arrows).observe(strip)
 // The search worker can return a partial index if a feed times out. Reuse
 // the map's city coordinates when available without delaying the first results.
 let atlasPoints={},pickerHubs=[]
 context.cityPoints?.then(points=>{
  atlasPoints=points
  if(result)fillGallery(result.summary)
 })
 function fillGallery({hubs,cities}){
  hubs=hubs.map(h=>!h.point&&Object.hasOwn(atlasPoints,h.name)?{...h,point:atlasPoints[h.name]}:h)
  const key=JSON.stringify(hubs)
  if(key===galleryKey)return
  galleryKey=key
  pickerHubs=hubs
  const byName=new Map(hubs.map(row=>[row.name,row]))
  const withJobs=featured.map(city=>byName.get(city)).filter(hub=>hub&&hub.jobs>0).sort((a,b)=>b.jobs-a.jobs||b.companies-a.companies)
  const galleryHubs=withJobs.length?withJobs:featured.map(city=>byName.get(city)).filter(Boolean)
  const tiles=[]
  for(const hub of galleryHubs){
   const city=hub.name
   const b=button('',()=>citySearch(city),'hub-cover')
   b.dataset.city=city
   const img=new Image();img.alt='';img.decoding='async'
   img.loading=tiles.length<5?'eager':'lazy'
   if(tiles.length<2)img.fetchPriority='high'
   img.onerror=()=>{img.remove();b.classList.add('no-cover')}
   img.src=cover(city)
   const label=el('span',city),count=el('small',fmt(hub.companies,'companies')+(hub.jobs?' · '+fmt(hub.jobs,'jobs'):''))
   const photo=el('picture')
   photo.append(img)
   b.append(photo,label,count);tiles.push(b)
  }
  strip.replaceChildren(...tiles);arrows()
  $('city-gallery').hidden=!tiles.length
  renderHorizon(byName,tiles,citySearch,fmt)
  $('open-globe').disabled=!hubs.length
  options.elements.city.replaceChildren(new Option('All cities',''),...cities.map(city=>new Option(city,city)))
  $('all-hubs').textContent='All '+number(hubs.length)+' cities'
  $('all-hubs').disabled=false
 }
 $('open-globe').onclick=installCityPicker(()=>pickerHubs,citySearch,fmt)
 function focusCity(name){
  const focus=$('city-focus')
  const city=result.summary.hubs.find(h=>h.name===name)
  focus.hidden=!city
  root.classList.toggle('has-city',!!city)
  if(!city)return
  const stats=el('div')
  stats.append(el('strong',name),el('small',fmt(city.companies,'companies')+' · '+fmt(city.jobs,'jobs')))
  const image=cityPhoto(name)
  if(image&&featured.includes(name))image.src=cover(name==='Hyderabad'?'hyderabad-skyline':name)
  focus.replaceChildren(...(image?[image,stats]:[stats]))
 }
 function rebuildQuestion(remaining){
  // Rebuild only after an explicit edit. A subsequent Enter must repeat the
  // visible query, never silently reapply a chip the user just removed.
  const text=[]
  const terms=remaining.filter(f=>f.field==='term')
  for(const [i,term] of terms.entries()){
   if(i)text.push(terms[i-1].group===term.group?'or':'and')
   text.push(term.label)
  }
  if(remaining.length)text.push(result.kind)
  for(const part of remaining.filter(f=>f.field!=='term')){
   if(part.field==='city'||part.field==='country')text.push('in')
   text.push(part.field==='hiring'?'hiring':part.label)
  }
  query.value=text.join(' ')
  request.q=query.value
  request.kind=result.kind
 }
 function renderCriteria(){
  const box=$('explore-criteria')
  box.replaceChildren()
  const cities=result.filters.filter(f=>f.field==='city')
  const selected=cities.length===1?cities[0].value:''
  focusCity(selected)
  mapLink.textContent=selected&&selected.length<=16?'Map '+selected:'Full map & scout'
  mapLink.onclick=selected?event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey)return
   event.preventDefault();context.map(selected)
  }:null
  if(!filtered())return
  for(const {field,key,label} of result.filters){
   const chip=button(label,()=>{
    if(field==='city')request.city=''
    if(field==='mode')request.mode=''
    if(result.filters.length===1){query.value='';request={...empty(),kind:result.kind}}
    else rebuildQuestion(result.filters.filter(f=>f.key!==key&&!(f.field==='city'&&request.city)&&!(f.field==='mode'&&request.mode)))
    run();(filtered()?$('result-heading'):query).focus({preventScroll:true})
   })
   chip.setAttribute('aria-label','Remove '+label)
   box.append(chip)
  }
 }
 function render(append){
  const selected=result.kind,count=result.counts[selected]
  for(const field of ['city','mode'])if(request[field]&&!result.filters.some(f=>f.field===field&&f.value===request[field]))request[field]=''
  query.placeholder=request.city?'Search in '+request.city:example
  for(const tab of tabs){
   const kind=tab.dataset.kind
   tab.hidden=kind==='projects'&&(!filtered()||(result.kind!=='projects'&&!result.counts.projects))
   tab.setAttribute('aria-pressed',String(kind===selected))
   tab.querySelector('span').textContent=number(result.counts[kind])
  }
  if(!append)grid.replaceChildren()
  compare.prune()
  const cards=result.items.map(row=>listing(row,display,compare))
  grid.append(...cards)
  if(append)cards[0]?.querySelector('button')?.focus({preventScroll:true})
  $('result-heading').textContent=filtered()?fmt(count,selected)+(request.city?' in '+request.city:' found'):'Opportunities'
  $('explore-more').hidden=result.next===null
  $('explore-more').textContent='Show more '+selected
  $('explore-source').textContent=(result.local?'Browser index':'Local search index')+' · '+fmt(result.summary.companies,'companies')+' · '+fmt(result.summary.jobs,'jobs')+(result.partial?' · Some feeds unavailable':'')
  $('explore-filter').classList.toggle('is-active',!!(request.city||request.mode))
  status.textContent=fmt(count,selected)+' found.'
  renderCriteria()
  if(!count){
   const placeholder=el('div',null,'no-opportunities')
   placeholder.append(el('h3',selected==='projects'&&!filtered()?'No open projects yet':'No matching '+selected),
    el('p',filtered()?'Remove a filter or try another skill or city.':'New listings will appear here when they’re available.'))
   if(result.suggestion)placeholder.append(button('Try “'+result.suggestion+'”',()=>submit(result.suggestion)))
   if(filtered()){
    const other=tabs.filter(t=>result.counts[t.dataset.kind]>0)
    for(const tab of other){
     const kind=tab.dataset.kind
     placeholder.append(button('View '+fmt(result.counts[kind],kind),()=>{
      tab.click()
      tab.focus({preventScroll:true})
     }))
    }
    placeholder.append(button('Start over',reset))
   }
   if(selected==='projects')placeholder.append(button('Open team projects',()=>location.hash='projects'))
   grid.append(placeholder)
  }
 }
 async function run(append=false){
  closeSuggestions()
  controller?.abort();controller=new AbortController()
  const signal=controller.signal
  root.classList.toggle('searching',filtered())
  $('explore-sort').value=request.sort
  $('explore-more').disabled=true
  $('explore-filter').disabled=!result
  grid.setAttribute('aria-busy','true')
  status.textContent='Looking for matches…'
  if(!append){
   grid.replaceChildren(...Array.from({length:6},()=>el('div',null,'listing-loader')))
   $('explore-criteria').replaceChildren()
   $('result-heading').textContent=filtered()?'Searching…':'Opportunities'
   if(filtered())window.scrollTo({top:0,behavior:'instant'})
  }
  try{
   const next=await search({...request,offset:append?result.next:0},signal)
   if(signal.aborted||!active)return
   result=next;loadedAt=Date.now()
   fillGallery(result.summary);render(append)
  }catch{
   if(signal.aborted)return
   const notice=el('div',null,'no-opportunities')
   notice.append(el('h3',append?'More listings couldn’t load':'Listings couldn’t load'),
    el('p','Check your connection and try again. Your search is still here.'),
    button('Try again',()=>{
     notice.remove()
     run(append)
    }))
   if(!result)$('city-gallery').hidden=true
   if(append)grid.append(notice)
   else grid.replaceChildren(notice)
   $('explore-more').hidden=true
   $('result-heading').textContent='Explore opportunities'
   status.textContent='Listings unavailable. Try again.'
  }finally{
   if(!signal.aborted){
    grid.removeAttribute('aria-busy');$('explore-more').disabled=false;$('explore-filter').disabled=!result
   }
  }
 }
 function reset(){
  request=empty();query.value='';run();window.scrollTo({top:0,behavior:'instant'})
  if(!matchMedia('(pointer:coarse)').matches)query.focus({preventScroll:true})
 }
 function submit(text,kind=''){
  query.value=text.trim()
  request=withScope({...empty(),q:query.value,kind})
  run()
  if(matchMedia('(pointer:coarse)').matches)query.blur()
  if(!filtered())$('explore-results').scrollIntoView({block:'start'})
 }
 $('explore-form').onsubmit=e=>{e.preventDefault();submit(query.value)}
 query.oninput=()=>{if(!query.value&&request.q)reset()}
 for(const b of root.querySelectorAll('[data-query]'))b.onclick=()=>{request=empty();submit(b.dataset.query)}
 $('explore-reset').onclick=reset
 for(const home of document.querySelectorAll('header a[href="#home"]'))home.addEventListener('click',e=>{
  if(!active||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault();reset()
 })
 $('explore-more').onclick=()=>run(true)
 $('explore-sort').onchange=e=>{request.sort=e.target.value;run()}
 for(const tab of tabs)tab.onclick=()=>{request.kind=tab.dataset.kind;run()}
 $('explore-filter').onclick=()=>{
  for(const field of ['city','mode']){
   const inferred=result.filters.filter(f=>f.field===field)
   const input=options.elements[field]
   input.querySelector('[data-keep]')?.remove()
   if(inferred.length>1){
    const keep=new Option(inferred.map(f=>f.label).join(' or '),'__keep')
    keep.dataset.keep='';input.add(keep);input.value=keep.value
   }else input.value=request[field]||inferred[0]?.value||''
  }
  $('explore-filters').showModal()
 }
 options.onsubmit=e=>{
  e.preventDefault();$('explore-filters').close()
  const fields=['city','mode'].filter(field=>options.elements[field].value!=='__keep')
  if(result.filters.some(f=>fields.includes(f.field)))rebuildQuestion(result.filters.filter(f=>!fields.includes(f.field)))
  for(const field of fields)request[field]=options.elements[field].value
  run()
 }
 for(const dialog of root.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return
  const b=dialog.getBoundingClientRect()
  if(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom)dialog.close()
 })
 window.addEventListener('keydown',e=>{
  if(!active||e.key!=='/'||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return
  e.preventDefault();query.focus();query.select()
 })
 window.addEventListener('b4r:clear-drafts',()=>{
  request=empty();query.value='';loadedAt=0
  if(active)run()
 })
 function show(visible){
  active=visible
  if(!active){
   closeSuggestions()
   controller?.abort()
   for(const dialog of root.querySelectorAll('dialog[open]'))dialog.close()
   return
  }
  if(!result||Date.now()-loadedAt>60000||grid.hasAttribute('aria-busy'))run()
  requestAnimationFrame(arrows)
 }
 show.search=text=>{request=empty();submit(text)}
 return show
}
