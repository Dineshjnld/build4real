import {clearPreview,previewCities,onMapStartup} from '../atlas.js'
import {comparison} from './city-comparison.js'

const $=id=>document.getElementById(id)
function el(type,text){
 const item=document.createElement(type)
 item.textContent=text
 return item
}

// MapLibre gets city labels, counts and public centre points only. The list
// remains usable when WebGL or a city point is missing.
export function openDeskMap({mode,sets,points,nation,names,country,goToCity,review,watch,watchPanel,monogram,rankingOn,referralsOn,onReturn}){
 const dialog=$('desk-map'),kind=$('desk-map-mode'),region=$('desk-map-country'),city=$('desk-map-city')
 const list=$('desk-map-list'),note=$('desk-map-note')
 if(dialog.open)return
 const groups={referrals:'Matching referrals',picks:'My job picks',roles:'Indexed jobs',filtered:'Search results'}
 kind.replaceChildren(...Object.entries(sets).map(([k,v])=>new Option(groups[k]+' ('+v.length+')',k)))
 kind.value=mode
 let selected=watch?.city||''
 const monitor=$('desk-map-watch')
 const lifecycle=new AbortController()
 let starting=onMapStartup(()=>{
  starting=false
  if(dialog.open)paintMap()
 },lifecycle.signal)
 let paintMap=()=>{}
 function changeSet(prefer=''){
  const codes=[...new Set(sets[kind.value].map(r=>nation(r.city)))].sort()
  region.replaceChildren(new Option('Worldwide',''),...codes.map(code=>new Option(names[code]?.name||code,code)))
  region.value=codes.includes(prefer)?prefer:''
  pick(sets[kind.value].some(r=>r.city===selected&&(!region.value||region.value===nation(r.city)))?selected:'')
 }
 function pick(value){
  selected=value
  const rows=sets[kind.value].filter(r=>!region.value||nation(r.city)===region.value)
  const counts=new Map()
  for(const r of rows)counts.set(r.city,(counts.get(r.city)||0)+1)
  const places=[...counts].map(([city,count])=>({city,count,point:points[city]})).sort((a,b)=>b.count-a.count||a.city.localeCompare(b.city))
  city.replaceChildren(new Option('All cities',''),...places.map(p=>new Option(p.city+' · '+p.count,p.city)))
  city.value=selected
  const visible=rows.filter(r=>!selected||r.city===selected)
  const mapped=places.filter(p=>p.point&&(!selected||p.city===selected))
  $('desk-map-total').textContent=visible.length+(visible.length===1?' result':' results')+' · '+(selected||places.length+(places.length===1?' city':' cities'))
  monitor.replaceChildren()
  monitor.hidden=!selected||!watchPanel
  if(!monitor.hidden)watchPanel(monitor,selected,watch?.tool||(kind.value==='referrals'?'referrals':'jobs'))
  list.replaceChildren()
  if(!visible.length){
   list.append(el('p',kind.value==='referrals'?'No new referral matches. Check your agent settings or explore indexed jobs.':kind.value==='picks'?'No current picks. Check that matching is active and your skill is listed.':'No indexed jobs match this search.'))
  }
  for(const r of visible){
   const item=el('article','')
   const tag=el('small',r.city+' · '+r.label)
   if(r.company&&monogram)item.append(monogram(r.company))
   item.append(el('h4',r.title),tag,el('p',r.detail))
   const actions=el('div','')
   actions.className='buttons'
   if(r.offer){
    const open=el('button','Review referral')
    open.onclick=()=>{dialog.close('navigate');review(r.offer)}
    actions.append(open)
   }
   if(r.source){
    const a=el('a','Source ↗')
    a.href=r.source;a.target='_blank';a.rel='noopener noreferrer'
    actions.append(a)
   }
   if(points[r.city]){
    const jump=goToCity(r.city)
    jump.addEventListener('click',()=>dialog.close('navigate'),{capture:true})
    actions.append(jump)
   }
   item.append(actions);list.append(item)
  }
  list.scrollTop=0
  // Only redraw the map after a slow startup. Preserve list focus, position
  // and any filters the visitor changed while the geometry was loading.
  paintMap=()=>{
   previewCities(mapped,selected,pick,false,'desk')
   const fallback=$('desk-atlas').hidden&&visible.length?(starting?'Loading map. You can use the city list now. ':'Map unavailable. Use the city list. '):''
   note.textContent=fallback+'Pins show counts at approximate city centres. No personal location is shown. Select a city or pin to narrow results.'
  }
  paintMap()
 }
 const compare=comparison({dialog,sets,points,nation,names,watch,rankingOn,referralsOn,watchPanel,
  inspect(place,mode){
   watch=null
   kind.value=mode
   selected=place
   changeSet(nation(place))
  },
  resume(state){
   watch=null
   kind.value=state.kind
   selected=state.city
   changeSet(state.region)
   list.scrollTop=state.offset
  },
  draw(mapped,inspect,missing){
   paintMap=()=>{
    previewCities(mapped,'',inspect,false,'desk')
    const fallback=$('desk-atlas').hidden&&mapped.length?(starting?'Loading map. ':'Map unavailable. Use the list. '):''
    note.textContent=fallback+'Full index · Pins show jobs at approximate city centres. Select a pin or city to explore.'+
      (missing?' '+missing+' without coordinates appear only in the list.':'')
   }
   paintMap()
  }
 })
 kind.onchange=()=>{watch=null;changeSet(region.value)}
 region.onchange=()=>pick('')
 city.onchange=()=>pick(city.value)
 const close=dialog.querySelector('.desk-map-head button')
 dialog.returnValue=''
 dialog.classList.toggle('from-assistant',!!onReturn)
 close.textContent=onReturn?'Back to Ask AI':'Close'
 dialog.onclose=()=>{
  lifecycle.abort()
  compare.destroy()
  clearPreview()
  monitor.hidden=true
  monitor.replaceChildren()
  list.replaceChildren()
  for(const control of [kind,region,city]){control.onchange=null;control.replaceChildren()}
  dialog.onclose=null
  close.textContent='Close'
  dialog.classList.remove('from-assistant')
  if(!dialog.returnValue)onReturn?.()
 }
 dialog.showModal()
 dialog.scrollTop=0
 changeSet(watch?.city?nation(selected):country)
 compare.start()
}
