import {approvedBoardJob} from '../site-actions.js'
export const offices=[
 {company:'Zenoti',precision:'Building pin',building:'RMZ Futura · Block A',area:'Madhapur',point:[78.3752389655,17.4483737879],
  source:'https://www.zenoti.com/contact-us',pin:'https://myhq.in/office-space-for-rent/rmz-futura-block-a-madhapur'},
 {company:'Redwood Software',precision:'Tower pin',building:'Phoenix Equinox · Tower 2',area:'Gachibowli · Floor 17',point:[78.3736719944,17.4374162532],
  source:'https://www.redwood.com/contact-us/',pin:'https://myhq.in/office-space-for-rent/phoenix-equinox--tower-2-madhapur'},
 {company:'Accordion India',precision:'Tower pin',building:'RMZ Nexity · Tower 30',area:'HITEC City · Floor 8',point:[78.3832733,17.4310207],
  source:'https://www.accordion.com/careers/office-locations/hyderabad-office',pin:'https://properties.cityinfoservices.com/rmz-nexity-tower-30-hitec-city-hyderabad/thxgw4j/pjd'},
 {company:'Microsoft',precision:'Campus pin',building:'India Development Center',area:'Gachibowli campus',point:[78.34202,17.43076],
  source:'https://www.microsoft.com/en-in/msidc/hyderabad-campus',pin:'https://mapcarta.com/W159299918'},
 {company:'Amazon',precision:'Campus pin',building:'Amazon Hyderabad Campus',area:'Financial District',point:[78.34576,17.41999],
  source:'https://www.aboutamazon.in/news/workplace/amazons-largest-office-building-is-in-hyderabad',pin:'https://mapcarta.com/W782009439'},
 {company:'Wipro',precision:'Campus pin',building:'Manikonda Development Center',area:'Gachibowli SEZ',point:[78.34324,17.42618],
  source:'https://www.wipro.com/locations/',pin:'https://mapcarta.com/W186440854'},
 {company:'Oracle',precision:'Campus pin',building:'Oracle Campus · Phase 1',area:'HITEC City, Madhapur',point:[78.3737,17.44993],
  source:'https://www.oracle.com/apac/corporate/contact/field-offices/',pin:'https://mapcarta.com/W90465066'},
 {company:'Google',precision:'Campus pin',building:'DivyaSree Omega · Block 1 listed by employer',area:'Kothaguda',point:[78.37302,17.45889],
  source:'https://about.google/company-info/locations/',pin:'https://www.openstreetmap.org/way/846888935',checked:'2026-12-31'},
 {company:'Infosys',precision:'Campus pin',building:'Pocharam Development Center',area:'Pocharam · Medchal–Malkajgiri',point:[78.63592,17.44707],
  source:'https://www.infosys.com/contact/country/asia-pacific-infosys.html',pin:'https://india.worldplaces.me/view-place/58547465-infosys-campus-pocharam.html',checked:'2026-12-31'},
 {company:'Tata Consultancy Services',precision:'Campus pin',building:'TCS Adibatla SEZ',area:'Adibatla · Ranga Reddy',point:[78.56467,17.23115],zoom:16.72,compactZoom:15.72,
  source:'https://tsocmms.nic.in/TLNPCB/industryRegMaster/show/448914',sourceLabel:'Registered address',
  pin:'https://india.worldplaces.me/business-service-in-hyderabad/52880568-tcs-adibatla.html',checked:'2026-12-31'}
]
export function officeFor(item){
 return item.city==='Hyderabad'&&offices.find(o=>o.company===item.label.split(' · ')[0])
}
export function officeRoute(office){
 return '#world?'+new URLSearchParams({office:office.company})
}

export function installOfficeList(panel){
 const select=panel.querySelector('select')
 const evidence=panel.querySelector('.fallback-office-evidence')
 for(const office of offices)select.add(new Option(office.company,office.company))
 function show(){
  const office=offices.find(item=>item.company===select.value)
  evidence.hidden=!office
  if(!office)return
  evidence.querySelector('p').textContent=[office.building,office.area,office.precision,
   office.checked&&'Sources checked '+office.checked].filter(Boolean).join(' · ')
  const [employer,map]=evidence.querySelectorAll('a')
  employer.textContent=office.sourceLabel||'Employer address'
  employer.href=office.source
  map.href=office.pin
 }
 function fromRoute(){
  const [route,query]=location.hash.split('?')
  const office=route==='#world'&&new URLSearchParams(query).get('office')
  select.value=offices.some(item=>item.company===office)?office:''
  show()
 }
 select.addEventListener('change',show)
 window.addEventListener('hashchange',fromRoute)
 fromRoute()
}

// Reverse shortest-path search from a street near the property pin. Only
// connected map vertices are traversed. This is not a pedestrian-access audit.
export function approach(nodes,distance,wanted){
 const candidates=[...nodes].map(n=>[distance(n.pt),n]).filter(([m])=>m<=135).sort((a,b)=>a[0]-b[0])
 for(const [gap,start] of candidates){
  if(start.checked)continue
  const cost=new Map([[start,0]]),next=new Map(),queue=[start]
  let last=start
  while(queue.length){
   queue.sort((a,b)=>cost.get(b)-cost.get(a))
   const n=queue.pop()
   if(n.checked)continue
   n.checked=true
   last=n
   if(cost.get(n)>=wanted)break
   for(const edge of n.edges){
    if(edge.checked)continue
    const d=cost.get(n)+n.pt.dist(edge.pt)
    if(d<(cost.get(edge)??Infinity)){
     cost.set(edge,d);next.set(edge,n);queue.push(edge)
    }
   }
  }
  if(cost.get(last)<85)continue
  const points=[]
  for(let n=last;n;n=next.get(n))points.push({pt:n.pt,length:cost.get(last)-cost.get(n)})
  points.gap=Math.round(gap)
  return points
 }
}

export function district(box,choose){
 const dock=document.createElement('section')
 dock.id='hyd-dock';dock.hidden=true
 dock.innerHTML='<div class="hyd-kicker">HYDERABAD &nbsp; / &nbsp; '+offices.length+' OFFICE PINS · SIMULATED TRAFFIC</div><nav aria-label="Hyderabad offices"></nav><strong></strong><div class="hyd-address"></div><div class="hyd-precision"></div><div class="hyd-links"><a target="_blank" rel="noopener noreferrer">Employer address ↗</a><a target="_blank" rel="noopener noreferrer">Map pin ↗</a></div><a class="hyd-directory" href="#discover">Search the city directory</a><br><small>Hyderabad openings are city-level · Confirm worksite with employer</small>'
 const pin=document.createElement('div')
 const details=document.createElement('div')
 details.id='hyd-office-details'
 const heading=dock.querySelector('strong')
 for(const child of [...dock.children].slice(3))details.append(child)
 const toggle=document.createElement('button')
 toggle.type='button'
 toggle.className='hyd-expand'
 toggle.setAttribute('aria-controls',details.id)
 function compact(expanded){
  dock.dataset.expanded=String(expanded)
  toggle.setAttribute('aria-expanded',String(expanded))
  toggle.textContent=expanded?'Hide office details':'Show office details'
 }
 compact(false)
 toggle.onclick=()=>compact(dock.dataset.expanded!=='true')
 heading.after(toggle,details)
 pin.className='hyd-pin';pin.hidden=true
 const openings=document.createElement('details')
 const label=document.createElement('summary')
 openings.append(label)
 details.append(openings)
 let selected,rows=[],feedState='loading'
 const retry=document.createElement('button')
 retry.type='button'
 retry.textContent='Retry listings'
 retry.onclick=loadListings
 function populate(){
  if(!selected)return
  openings.replaceChildren(label)
  if(feedState!=='ready'){
   label.textContent=feedState==='loading'?'Loading listings…':'Listings unavailable'
   if(feedState==='error')openings.append(retry)
   return
  }
  const now=Date.now()
  const matches=rows.filter(r=>r.company===selected.company&&Date.parse(r.checked)<=now&&
   now-Date.parse(r.checked)<14*86400000&&(!r.deadline||Date.parse(r.deadline)>now))
  label.textContent=matches.length?matches.length+' Hyderabad '+(matches.length===1?'opening':'openings'):'No recent listings available'
  for(const r of matches){
   const a=document.createElement('a')
   a.href=r.url;a.target='_blank';a.rel='noopener noreferrer'
   a.textContent=r.role+' · '+(r.years?r.years[0]+(r.years[1]==null?'+':'–'+r.years[1])+' years':'Check requirements')+' · Checked '+r.checked.slice(0,10)
   openings.append(a)
  }
 }
 async function loadListings(){
  feedState='loading'
  populate()
  try{
   const response=await fetch('/assets/jobs.json',{cache:'no-store',signal:AbortSignal.timeout(15000)})
   if(!response.ok)throw Error('Listings unavailable')
   const data=await response.json()
   rows=data.jobs.filter(r=>r?.city==='Hyderabad'&&!r.cached&&approvedBoardJob(r))
   feedState='ready'
  }catch{
   feedState='error'
  }
  populate()
 }
 loadListings()
 const buttons=offices.map(o=>{
  const b=document.createElement('button')
  b.textContent=o.company;b.onclick=()=>choose(o)
  dock.querySelector('nav').append(b)
  return b
 })
 box.parentElement.append(dock,pin)
 const [source,geo]=dock.querySelectorAll('a')
 return {
  show(o){
   dock.hidden=pin.hidden=!o
   if(!o)return
   selected=o;openings.open=false;populate()
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(offices[i]===o)))
   const active=buttons[offices.indexOf(o)]
   const nav=active.parentElement
   nav.scrollLeft=active.offsetLeft-nav.offsetLeft-(nav.clientWidth-active.offsetWidth)/2
   dock.querySelector('strong').textContent=o.building
   dock.querySelector('.hyd-address').textContent=o.area
   dock.querySelector('.hyd-precision').textContent=o.precision+(o.checked?' · Sources checked '+o.checked:'')
   source.textContent=(o.sourceLabel||'Employer address')+' ↗'
   source.href=o.source;geo.href=o.pin
   pin.textContent=o.company
  },
  project(map,o){
   if(!o||dock.hidden)return
   const pt=map.project(o.point)
   pin.style.transform='translate('+pt.x+'px,'+pt.y+'px) translate(-50%,-100%)'
  }
 }
}
