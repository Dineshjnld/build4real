import {cityAliases} from './geo.js'
import {cityPhoto} from './place-labels.js'

const $=id=>document.getElementById(id)
const mapped=city=>Array.isArray(city.point)&&city.point.length===2&&city.point.every(Number.isFinite)
 &&Math.abs(city.point[0])<=180&&Math.abs(city.point[1])<=90

export function installCityPicker(getCities,search,format){
 const picker=$('hub-picker'),query=$('hub-query'),list=$('hub-choices')
 const stage=$('globe-stage'),panel=$('city-globe'),toggle=$('show-globe'),go=$('globe-go')
 const counts=h=>format(h.companies,'companies')+' · '+(h.jobs?format(h.jobs,'jobs'):'Directory only')
 const help=$('globe-help'),instructions=help.textContent
 const rows=new Map()
 go.firstElementChild.setAttribute('aria-live','polite')
 let globe,selection,places=[],generation=0,enabled,preview
 function highlight(next){
  if(preview){
   preview.removeAttribute('data-preview')
   preview.removeAttribute('aria-current')
  }
  preview=next
  if(preview){
   preview.setAttribute('data-preview','')
   preview.setAttribute('aria-current','true')
  }
 }
 function openCity(city){
  if(!city)return
  picker.close();search(city.name)
 }
 function select(city,reveal=true,move=true){
  selection=city
  if(panel.hidden)return
  highlight(rows.get(city))
  if(reveal&&preview)preview.scrollIntoView({block:'nearest'})
  go.disabled=!city
  go.firstElementChild.textContent=city?'Explore '+city.name+' →':'No mapped cities'
  go.lastElementChild.textContent=city?counts(city):''
  $('globe-prev').disabled=$('globe-next').disabled=places.length<2
  help.textContent=city?instructions:'Search for another city to see its location.'
  if(move)globe?.focus(city)
 }
 function step(n){
  if(places.length)select(places[(places.indexOf(selection)+n+places.length)%places.length])
 }
 function render(){
  const term=query.value.toLowerCase().trim()
  const alias=Object.hasOwn(cityAliases,term)?cityAliases[term]:''
  const matches=getCities().filter(h=>h.name===alias||h.name.toLowerCase().includes(term))
  rows.clear()
  for(const h of matches){
   const b=document.createElement('button'),title=document.createElement('span'),note=document.createElement('small')
   b.type='button';b.dataset.city=h.name;title.textContent=h.name;note.textContent=counts(h)
   const photo=cityPhoto(h.name)
   if(photo)b.append(photo)
   b.append(title,note)
   b.onclick=()=>openCity(h)
   b.tabIndex=rows.size?-1:0
   b.onfocus=()=>{
    const active=list.querySelector('[tabindex="0"]')
    if(active)active.tabIndex=-1
    b.tabIndex=0
    if(mapped(h))select(h,false)
   }
   rows.set(h,b)
  }
  list.replaceChildren(...rows.values());list.scrollTop=0
  if(!matches.length){
   const empty=document.createElement('p')
   empty.setAttribute('role','status');empty.textContent='No city matches. Try a shorter name.'
   list.append(empty)
  }
  places=matches.filter(mapped)
  select(places[0],false,false)
  globe?.update(places,selection)
 }
 function stop(){
  generation++
  globe?.dispose();globe=null
  stage.removeAttribute('aria-busy')
  panel.hidden=true;toggle.setAttribute('aria-pressed','false')
  highlight()
 }
 async function show(){
  const visit=++generation
  panel.hidden=false;toggle.setAttribute('aria-pressed','true')
  stage.setAttribute('aria-busy','true');select(selection)
  const unavailable=()=>{
   if(generation!==visit)return
   const refocus=panel.contains(document.activeElement)||document.activeElement===toggle
   stop();toggle.disabled=true
   $('globe-note').textContent='3D preview unavailable. You can still search and select any listed city.'
   if(refocus&&picker.open)query.focus()
  }
  try{
   const {mountGlobe}=await import('./city-globe.js')
   if(generation!==visit||!picker.open)return
   globe=mountGlobe(stage,{select,step,open:()=>openCity(selection),unavailable})
   globe.update(places,selection)
  }catch{unavailable()}
 }
 function launch(withGlobe){
  if(picker.open)return
  if(!panel.hidden)stop()
  // Failed GPU allocation or a dropped texture request can be temporary.
  toggle.disabled=false;$('globe-note').textContent=''
  // A mobile keyboard would otherwise cover the globe on direct entry.
  const mobileGlobe=withGlobe&&innerWidth<=760
  query.autofocus=!mobileGlobe;toggle.autofocus=mobileGlobe
  query.value='';render();picker.showModal()
  if(withGlobe)show()
 }
 $('all-hubs').onclick=()=>launch(enabled??(innerWidth>760&&!navigator.connection?.saveData))
 toggle.onclick=()=>{enabled=panel.hidden;enabled?show():stop()}
 $('globe-prev').onclick=()=>step(-1)
 $('globe-next').onclick=()=>step(1)
 go.onclick=()=>openCity(selection)
 picker.addEventListener('close',()=>{if(!picker.open)stop()})
 query.oninput=render
 query.onkeydown=event=>{
  if(event.isComposing)return
  const first=list.querySelector('button')
  if(event.key==='ArrowDown'){event.preventDefault();first?.focus()}
  if(event.key==='Enter'){event.preventDefault();first?.click()}
 }
 list.onkeydown=event=>{
  if(event.key==='Home'||event.key==='End'){
   event.preventDefault()
   const target=event.key==='Home'?list.firstElementChild:list.lastElementChild
   target?.focus()
   return
  }
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault()
   const next=event.key==='ArrowDown'?event.target.nextElementSibling:event.target.previousElementSibling
   const target=next||(event.key==='ArrowUp'?query:event.target)
   target.focus()
  }
 }
 // The dedicated globe trigger opts into 3D once, without changing the
 // remembered list preference. Native modal close returns focus to the opener.
 return event=>{
  event?.currentTarget?.focus({preventScroll:true})
  launch(true)
 }
}
