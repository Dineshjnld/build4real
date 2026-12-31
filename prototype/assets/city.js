import {spaceWalkers} from './walker-spacing.js'
import {offices,officeFor,approach,district} from './hyderabad.js'
const sites={
 Bengaluru:[77.6102,12.9755],Hyderabad:[78.3827,17.4484],Mumbai:[72.867,19.065],
 Chennai:[80.242,13.041],Pune:[73.842,18.52]
}
const names=['Navigator','Job scout','Event guide']
const colors=['#d4fb60','#ffa356','#64e3d2']
function robot(i){
 const el=document.createElement('div')
 el.className='city-bot'
 el.style.setProperty('--shell',colors[i])
 el.setAttribute('aria-hidden','true')
 el.innerHTML='<span></span><svg viewBox="0 0 64 74"><ellipse cx="32" cy="68" rx="20" ry="4" fill="#18372855"/><g stroke="#162f30" stroke-width="2"><rect class="foot" x="19" y="54" width="11" height="13" rx="5"/><rect class="foot other" x="35" y="54" width="11" height="13" rx="5"/><g class="torso"><rect x="15" y="35" width="34" height="24" rx="12" fill="white"/><path d="M22 42h20v8H22z" fill="var(--shell)"/><rect x="8" y="37" width="10" height="16" rx="5" fill="var(--shell)"/><rect x="46" y="37" width="10" height="16" rx="5" fill="var(--shell)"/><path d="M32 14V6"/><circle cx="32" cy="5" r="4" fill="var(--shell)"/><rect x="6" y="10" width="52" height="31" rx="14" fill="var(--shell)"/><rect x="11" y="15" width="42" height="22" rx="10" fill="#112936"/><path d="M23 23v6m18-6v6" stroke="#7ffff0" stroke-linecap="round" stroke-width="4"/></g></g></svg>'
 el.firstChild.textContent=names[i]
 return el
}
// Pick a continuous visible stretch of mapped street. Never use a listing's
// city centroid as a precise office or a walking destination.
function street(map,w,h,office){
 const layers=map.getStyle().layers.filter(l=>l.type==='line'&&l['source-layer']==='transportation').map(l=>l.id)
 if(!layers.length)return
 const nodes=new Map()
 function vertex(pt){
  if(pt.x<40||pt.x>w-40||pt.y<(office?145:190)||pt.y>h-(office?Math.min(225,h*.28):76))return
  const key=pt.x.toFixed(3)+','+pt.y.toFixed(3)
  if(!nodes.has(key))nodes.set(key,{pt,edges:new Set()})
  return nodes.get(key)
 }
 for(const f of map.queryRenderedFeatures({layers})){
  if(!['minor','service','path','residential','tertiary','secondary','primary','pedestrian'].includes(f.properties.class))continue

  if(f.properties.brunnel==='tunnel'||f.properties.access==='private')continue
  const g=f.geometry
  for(const coords of g.type==='MultiLineString'?g.coordinates:g.type==='LineString'?[g.coordinates]:[]){
   let prev
   for(let i=1;i<coords.length;i++){
    const a=map.project(coords[i-1]),b=map.project(coords[i])
    const steps=Math.min(128,Math.max(1,Math.ceil(a.dist(b)/12)))
    for(let n=i===1?0:1;n<=steps;n++){
     const node=vertex(n===steps?b:a.add(b.sub(a).mult(n/steps)))
     if(node&&prev&&prev!==node){node.edges.add(prev);prev.edges.add(node)}
     prev=node
    }
   }
  }
 }
 // Explore simple walks, rotating the preferred exit at junctions.
 let best,score=0
 if(office){
  const pin=maplibregl.LngLat.convert(office.point)
  best=approach(nodes.values(),pt=>map.unproject(pt).distanceTo(pin),Math.min(w*.55,360))
  if(best)for(const point of best)point.geo=maplibregl.MercatorCoordinate.fromLngLat(map.unproject(point.pt))
  return best
 }
 const starts=[...nodes.values()].filter(n=>n.edges.size!==2)
 if(!starts.length)starts.push(...nodes.values())
 for(const [index,start] of starts.slice(0,300).entries()){
  const seen=new Set(),chain=[]
  let node=start,length=0
  while(node&&length<w*1.45&&chain.length<500){
   seen.add(node)
   const pt=node.pt
   if(chain.length)length+=pt.dist(chain.at(-1).pt)
   chain.push({pt,length})
   const exits=[...node.edges].filter(n=>!seen.has(n))
   node=exits[(index+chain.length)%exits.length]
  }
  const end=chain.at(-1).pt
  const rank=length+Math.abs(end.x-start.pt.x)-Math.abs(end.y-h*.57)*.35
  if(length>110&&rank>score){score=rank;best=chain}
 }
 if(best)for(const point of best){
  point.geo=maplibregl.MercatorCoordinate.fromLngLat(map.unproject(point.pt))
 }
 return best
}
export function installCity(map,box,streets,tilt,reset,manual){
 const panel=document.getElementById('city-tour'),city=panel.querySelector('select')
 const out=panel.querySelector('output'),run=document.getElementById('tour-run'),pause=document.getElementById('tour-pause')
 let office=null
 const districtUI=district(box,o=>{
  office=o
  start()
 })
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const follow=document.getElementById('follow-agent')
 let tracking=false,nextShot=0
 function track(enabled){
  tracking=enabled
  follow.setAttribute('aria-pressed',String(enabled))
  follow.textContent=enabled?'Exit follow':'Follow agent'
  nextShot=0
 }
 follow.onclick=()=>{
  track(!tracking)
  if(!tracking)map.stop()
  else if(path)shot()
 }
 map.on('movestart',e=>{if(e.originalEvent&&tracking)track(false)})
 function shot(){
  if(!tracking||!path||positions[0]==null)return
  const center=locate(positions[0]).toLngLat()
  const still=reduce.matches||paused
  const arrival=visit?.arrivedAt!=null
  const bearing=-24+22*Math.sin(time/7200)
  nextShot=time+1750
  map.easeTo({center,bearing,pitch:arrival?54:60,zoom:arrival?18.35:18.85,
   offset:[0,Math.min(48,box.clientHeight*.06)],duration:still?0:1700,
   easing:t=>t*t*(3-2*t),essential:false})
 }
 const bots=names.map((_,i)=>robot(i))
 const layer=document.createElement('div')
 layer.className='city-actors'
 const relay=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const trail=document.createElementNS(relay.namespaceURI,'polyline')
 relay.setAttribute('aria-hidden','true')
 relay.append(trail)
 const routeLine=relay.cloneNode(false),road=document.createElementNS(relay.namespaceURI,'polyline')
 routeLine.classList.add('office-route')
 routeLine.append(road)
 layer.append(routeLine,relay)
 layer.append(...bots)
 box.parentElement.append(layer)
 let path,frame,last=0,time=0,meeting=0,paused=false,active=false,workers=[],timeout,origin,placeName=''
 let draw
 import('./city-models.js').then(({createWalkers})=>{
  draw=createWalkers(map,layer,colors)
  if(path)render(performance.now())
 }).catch(()=>layer.classList.remove('models-ready'))
 const sweep=document.createElement('div')
 sweep.className='city-sweep'
 sweep.setAttribute('aria-hidden','true')
 layer.prepend(sweep)
 const destination=document.createElement('div')
 destination.className='city-destination'
 destination.hidden=true
 layer.append(destination)
 let localJobs=[],itinerary=[],visit=null,live=null,order=0,restUntil=0,lastDistance=-1
 const positions=[],avoidance=[]
 function leave(){
  visit=null;live=null;lastDistance=-1;destination.hidden=true
  road.removeAttribute('points')
  delete layer.dataset.destination
  restUntil=time+3500
  bots.forEach((b,i)=>b.firstChild.textContent=names[i])
 }
 function begin(item,automatic){
  leave()
  meeting=0
  const code=[...item.id].reduce((n,c)=>(31*n+c.charCodeAt(0))>>>0,0)
  const mapped=office&&officeFor(item)===office
  visit={item,automatic,mapped,ratio:mapped?1:.31+(code%39)/100,arrivedAt:null}
  destination.textContent=mapped
   ?'Company location preview · '+office.company+(item.kind==='job'?' · Worksite unconfirmed':'')
   :'Virtual stop · '+item.label
  destination.hidden=false
  if(mapped)layer.dataset.destination=office.company
  bots[0].firstChild.textContent='My agent'
 }
 window.addEventListener('citylocaljobs',({detail})=>{
  if(!localJobs.length&&!detail.length)return
  localJobs=detail
  order=0
  if(visit?.automatic)leave()
  restUntil=time
 })
 window.addEventListener('cityqueue',({detail})=>{
  itinerary=detail
  if(!localJobs.length&&visit?.automatic&&!detail.some(i=>visit.item.id===i.id))leave()
  if(active&&path&&!visit)render(performance.now())
 })
 window.dispatchEvent(new Event('cityready'))
 window.addEventListener('cityvisit',({detail})=>{
  if(!detail){leave();return}
  if(!active){window.dispatchEvent(new Event('citycancel'));return}
  stop()
  const hub=Object.hasOwn(sites,detail.city)?detail.city:'Bengaluru'
  const selected=officeFor(detail)
  if(city.value!==hub||!path||selected&&office!==selected){
   city.value=hub;office=selected||null;start()
  }
  begin(detail,false)
  if(path)render(performance.now())
 })
 window.addEventListener('citypeer',({detail})=>{
  if(!visit||visit.automatic)return
  live=detail.present?detail:null
  layer.dataset.turn=detail.turn||''
  bots[2].firstChild.textContent=live?(detail.host?'Applicant agent':'Host agent'):names[2]
  if(live?.ready)bots[1].firstChild.textContent=detail.turn||'Reviewing fit'
  if(path)render(performance.now())
 })
 function locate(d){
  const j=Math.max(1,path.findIndex(p=>p.length>=d))
  const a=path[j-1],b=path[j],k=(d-a.length)/(b.length-a.length||1)
  return new maplibregl.MercatorCoordinate(a.geo.x+(b.geo.x-a.geo.x)*k,a.geo.y+(b.geo.y-a.geo.y)*k,0)
 }
 function travelToStop(total,dt){
  if(!visit||meeting&&time-meeting<5800)return
  const goal=visit.ratio*total
  const dest=locate(goal),pt=map.project(dest.toLngLat())
  destination.style.transform='translate('+pt.x+'px,'+pt.y+'px) translate(-50%,8px)'
  for(const i of live?[0,2]:[0]){
   const target=i===0?goal:goal+(visit.mapped?-1:1)*Math.min(62,total*.18)
   const current=positions[i]??(i===0 ? .12 : .86)*total
   const delta=target-current
   positions[i]=reduce.matches?target:current+Math.sign(delta)*Math.min(Math.abs(delta),dt*.082)
  }
  const remaining=Math.abs(goal-positions[0])
  const here=locate(positions[0]).toLngLat()
  if(visit.mapped){
   const pts=[here,...path.filter(n=>n.length>positions[0]).map(n=>n.geo.toLngLat())]
   road.setAttribute('points',pts.map(p=>{const q=map.project(p);return q.x+','+q.y}).join(' '))
  }
  // Distance along the remaining road bends, including partial end segments.
  let cursor=here,length=0
  const ahead=goal>=positions[0]
  const lo=Math.min(goal,positions[0]),hi=Math.max(goal,positions[0])
  for(let j=0;j<path.length;j++){
   const node=path[ahead?j:path.length-1-j]
   if(node.length<=lo||node.length>=hi)continue
   const next=node.geo.toLngLat()
   length+=cursor.distanceTo(next)
   cursor=next
  }
  const metres=remaining<.01?0:Math.ceil(length+cursor.distanceTo(dest.toLngLat()))
  if(metres!==lastDistance){
   lastDistance=metres
   window.dispatchEvent(new CustomEvent('cityarrival',{detail:{id:visit.item.id,arrived:remaining<.01,metres,city:city.value,office:visit.mapped?office.building:null,gap:path.gap}}))
  }
  if(remaining<.01){
   visit.arrivedAt??=time
   bots[0].firstChild.textContent=live?.ready?'In discussion':'At stop'
   if(visit.mapped)destination.textContent='Street arrival · '+office.company+' · '+path.gap+' m to pin'
    +(visit.item.kind==='job'?' · Worksite unconfirmed':'')
   if(visit.automatic&&time-visit.arrivedAt>4000)leave()
  }
 }
 function clear(){
  cancelAnimationFrame(frame)
  avoidance.length=0
  last=0
  layer.hidden=true
  draw?.(null)
  positions.length=0;lastDistance=-1
  if(visit&&!visit.automatic)window.dispatchEvent(new Event('citycancel'))
  path=null
 }
 function render(now){
  cancelAnimationFrame(frame)
  if(!active||document.hidden||chat?.open||!path){last=0;return}
  const move=!paused&&!reduce.matches
  layer.toggleAttribute('data-still',!move)
  const dt=last&&move?Math.min(150,now-last):0
  time+=dt
  last=now
  districtUI.project(map,office)
  const total=path.at(-1).length
  const queue=city.value==='Hyderabad'&&localJobs.length?localJobs:itinerary
  if(!visit&&queue.length&&time>=restUntil&&!reduce.matches&&!workers.length&&(!meeting||time-meeting>6500)){
   const local=queue.filter(i=>i.city===city.value||i.city==='Online'||!Object.hasOwn(sites,i.city))
   const verified=office?local.filter(officeFor):[]
   const options=verified.length?verified:office?local.filter(i=>i.city==='Online'||i.kind==='team'):local
   if(options.length){
    const item=options[order++%options.length]
    const next=officeFor(item)
    if(next&&next!==office){
     office=next
     order--
     start()
     return
    }
    begin(item,true)
   }
  }
  travelToStop(total,dt)
  const progress=meeting?Math.max(0,Math.min(1,(time-meeting)/1700,(meeting+5800-time)/1500)):0
  const mix=progress*progress*(3-2*progress)
  layer.hidden=false
  const anchors=[],feet=[],routes=[]
  for(const [i,bot] of bots.entries()){
   const travel=(time*(.032+i*.004)/total+[.12,1.49,.86][i])%2
   const idle=1-Math.abs(1-travel)
   const u=idle*(1-mix)+mix*(.5+(i-1)*Math.min(.36,88/total))
   if(!visit||mix>0||i===1||i===2&&!live){
    const before=positions[i]??u*total
    positions[i]=mix>0?u*total:before+Math.sign(u*total-before)*Math.min(Math.abs(u*total-before),dt*.09)
   }
   routes.push(locate(positions[i]))
  }
  const projected=routes.map(p=>map.project(p.toLngLat()))
  const scale=Math.min(2,Math.max(1,2**((map.getZoom()-16.35)*.34)))
  const spaced=spaceWalkers(projected,avoidance,dt,38*scale,70*scale)
  for(const [i,bot] of bots.entries()){
   const {x,y}=spaced[i]
   const geo=routes[i]
   if(Math.abs(x-projected[i].x)+Math.abs(y-projected[i].y)>.01){
    const adjusted=maplibregl.MercatorCoordinate.fromLngLat(map.unproject([x,y]))
    adjusted.z=geo.z
    feet.push(adjusted)
   }else feet.push(geo)
   bot.dataset.ground=String(Math.round(y))
   bot.dataset.anchor=geo.x.toFixed(9)+','+geo.y.toFixed(9)
   anchors.push([x,y-18])
   bot.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-100%)'
   bot.style.zIndex=Math.round(y)
   bot.classList.toggle('walking',move&&mix<1&&!(i===0&&visit?.arrivedAt!=null))
   bot.classList.toggle('meeting',mix>.85||!!(live?.ready&&i!==1&&visit?.arrivedAt!=null))
  }
  const taken=[]
  const pin=layer.parentElement.querySelector('.hyd-pin:not([hidden])')
  if(pin){
   const rect=pin.getBoundingClientRect(),frame=layer.getBoundingClientRect()
   taken.push({x:(rect.left+rect.right)/2-frame.left,width:rect.width,
    top:rect.top-frame.top,bottom:rect.bottom-frame.top})
  }
  for(const [i,bot] of bots.entries()){
   const tag=bot.firstChild,x=Math.round(spaced[i].x),ground=Number(bot.dataset.ground)
   const width=tag.offsetWidth||84,height=tag.offsetHeight||24
   let bottom=ground-(layer.classList.contains('models-ready')&&Number(bot.dataset.labelLift)||bot.offsetHeight+6)
   for(const previous of taken.sort((a,b)=>b.bottom-a.bottom)){
    if(Math.abs(previous.x-x)<(width+previous.width)/2+6&&bottom>previous.top-6&&bottom-height<previous.bottom+6)
     bottom=previous.top-6
   }
   taken.push({x,width,top:bottom-height,bottom})
   tag.style.bottom=(ground-bottom)+'px'
  }
  layer.classList.toggle('in-conversation',!!live?.ready)
  const talking=live?.ready&&visit?.arrivedAt!=null&&Math.abs(positions[2]-positions[0])<=65
  draw?.(feet,mix,move,talking,office,path,dt)
  relay.style.opacity=String(talking?1:mix)
  if(talking)trail.setAttribute('points',[anchors[0],anchors[2]].join(' '))
  if(mix)trail.setAttribute('points',anchors.join(' '))
  if(move)frame=requestAnimationFrame(render)
  if(move&&tracking&&time>=nextShot&&!map.isMoving())shot()
 }
 function place(settled=false){
  if(!active||!streets.checked||map.getZoom()<14||map.isMoving())return
  if(!map.getStyle()?.layers?.length)return
  if(office)tintDistrict()
  if(path)return
  if(!path){
   districtUI.project(map,office)
   path=street(map,box.clientWidth,box.clientHeight,office)
   placeName=''
   if(path){
    const mid=path.find(p=>p.length>=path.at(-1).length/2).pt
    const layers=map.getStyle().layers.filter(l=>l['source-layer']==='poi').map(l=>l.id)
    let nearest=145
    for(const f of layers.length?map.queryRenderedFeatures({layers}):[]){
     const label=f.properties['name:en']||f.properties.name
     if(!label||f.geometry.type!=='Point')continue
     const d=mid.dist(map.project(f.geometry.coordinates))
     if(d<nearest){placeName=label;nearest=d}
    }
   }
  }
  if(path)render(performance.now())
  if(!origin&&office)out.textContent=path?'Street approach · '+path.gap+' m from property pin'
   :settled?'No connected street approach in view. Pan or zoom to try again.'
   :'Finding connected streets near '+office.company+'…'
  else if(!origin)out.textContent=path?'Roaming preview · '+(placeName?'Near '+placeName:'Mapped streets'):'Loading routes · Pan or zoom if empty'
 }
 function stop(){
  layer.classList.remove('scanning')
  clearTimeout(timeout)
  workers.forEach(w=>w.terminate())
  workers=[]
  run.textContent='Scan city'
  bots.forEach((b,i)=>b.firstChild.textContent=names[i])
 }
 function rendezvous(scan=false){
  if(path){
   const mid=path.find(p=>p.length>=path.at(-1).length/2)
   map.easeTo({center:mid.geo.toLngLat(),zoom:Math.min(map.getZoom(),16.5),
    duration:reduce.matches?0:scan?1700:850,offset:[0,35],
    ...(scan&&!reduce.matches?{bearing:map.getBearing()+13,pitch:56,zoom:Math.min(17.4,map.getZoom()+.3)}:{})})
  }
  meeting=time||1
 }
 window.addEventListener('citymatches',({detail})=>{
  if(!active||visit||workers.length||meeting&&time-meeting<6500)return
  bots[0].firstChild.textContent=detail.jobs+' role matches'
  bots[1].firstChild.textContent=detail.count+' referral matches'
  bots[2].firstChild.textContent=detail.events+' related events'
  clearTimeout(timeout)
  timeout=setTimeout(stop,8000)
 })
 window.addEventListener('cityexchange',({detail:{self,peer,sent}})=>{
  if(!active)return
  window.dispatchEvent(new Event('citycancel'))
  stop()
  origin=''
  rendezvous()
  bots[0].firstChild.textContent=self+' · You'
  bots[2].firstChild.textContent=peer
  bots[1].firstChild.textContent='Team link'
  out.textContent=sent?'Shared with '+peer:'Message from '+peer
  timeout=setTimeout(stop,8500)
 })
 const originalPaint=[]
 function tintDistrict(){
  if(originalPaint.length||!map.getStyle()?.layers?.some(l=>l['source-layer']==='transportation'))return
  for(const l of map.getStyle().layers){
   const source=l['source-layer']
   let color
   if(l.type==='background')color='#e9eddf'
   if(l.type==='fill'&&source==='water')color='#87c8d8'
   if(l.type==='fill'&&['park','landcover'].includes(source)&&/park|grass|wood|forest|garden/i.test(l.id))color='#a7cf99'
   if(l.type==='line'&&source==='transportation'&&!/rail|tunnel|ferry|aerial|runway|track|path|dash/i.test(l.id)){
    color=/case|casing|outline|border/i.test(l.id)?'#f8f6ec':/motorway|trunk|primary/i.test(l.id)?'#93a0a4':'#acb9b8'
   }
   if(l.type==='fill-extrusion'&&source==='building')
    color=['interpolate',['linear'],['to-number',['get','render_height'],6],0,'#ece5d5',10,'#c4d1d4',35,'#91acb9']
   if(!color)continue
   const key=l.type+'-color'
   originalPaint.push([l.id,key,map.getPaintProperty(l.id,key)])
   map.setPaintProperty(l.id,key,color)
  }
 }
 function end(){
  for(const [id,key,value] of originalPaint.splice(0))if(map.getLayer(id))map.setPaintProperty(id,key,value??null)
  track(false)
  if(visit)window.dispatchEvent(new Event('citycancel'))
  leave();stop();clear();active=false;panel.hidden=true
  districtUI.show(null)
  delete box.dataset.touring
  requestAnimationFrame(()=>map.resize())
  map.dragRotate.disable()
  map.touchZoomRotate.disableRotation()
 }
 function start(){
  end()
  if(!document.body.hasAttribute('data-world'))return
  panel.hidden=false
  if(!streets.checked){out.textContent='Street detail off · Catalog search available';return}
  active=true;manual();box.dataset.touring='yes'
  map.resize()
  meeting=0;origin=''
  out.textContent='Loading street geometry…'
  tilt.setAttribute('aria-pressed','true')
  office=city.value==='Hyderabad'?(office||offices[0]):null
  districtUI.show(office)
  const officeZoom=innerWidth<680?(office?.compactZoom??17.1):(office?.zoom??17.72)
  map.jumpTo({center:office?.point||sites[city.value],zoom:office?officeZoom:16.35,pitch:office?61:53,bearing:-24})
  map.dragRotate.enable()
  map.touchZoomRotate.enableRotation()
  place()
 }
 function route(){
  const was=active
  const [view,query]=location.hash.slice(1).split('?')
  if(view==='world'&&query){
   const name=new URLSearchParams(query).get('office')
   const selected=offices.find(item=>item.company===name)
   if(selected){city.value='Hyderabad';office=selected}
  }
  start()
  if(was&&!active){map.jumpTo({pitch:0,bearing:0});tilt.setAttribute('aria-pressed','false');reset()}
 }
 city.onchange=start
 pause.onclick=()=>{
  paused=!paused
  if(paused&&tracking)map.stop()
  pause.textContent=paused?'Resume':'Pause'
  last=0;render(performance.now())
 }
 run.onclick=()=>{
  window.dispatchEvent(new Event('citycancel'))
  clearTimeout(timeout)
  if(workers.length){stop();meeting=0;out.textContent='Search cancelled';return}
  const detail={city:city.value}
  window.dispatchEvent(new CustomEvent('citycatalog',{detail}))
  if(!detail.jobs){out.textContent='Catalog loading · Try again shortly';return}
  origin=city.value
  window.dispatchEvent(new Event('cityrescan'))
  layer.classList.add('scanning')
  meeting=0
  const channel=new MessageChannel()
  const fail=()=>{stop();meeting=0;out.textContent='Local search unavailable · Retry'}
  try{
   const make=()=>new Worker(new URL('./city-worker.js',import.meta.url),{type:'module'})
   workers.push(make());workers.push(make())
   const [jobs,events]=workers
   run.textContent='Cancel'
   out.textContent='Navigator → Job scout · Checking '+origin
   jobs.onmessage=({data})=>{
    if(!workers.includes(jobs))return
    out.textContent='Job scout → Event guide · '+data.count+' roles'
    bots[1].firstChild.textContent=data.count+' roles'
   }
   events.onmessage=({data})=>{
    if(!workers.includes(events))return
    stop()
    rendezvous(true)
    layer.classList.add('scanning')
    out.textContent=origin+' · '+data.count+' roles at '+data.employers+' employers · '+data.events+' city events · Snapshot'
    bots[1].firstChild.textContent=data.count+' roles'
    bots[2].firstChild.textContent=data.events+' events'
    const log=document.querySelector('#map-history ol')
    const item=document.createElement('li')
    item.textContent=new Date().toLocaleTimeString()+' · '+out.textContent
    log.prepend(item)
    if(log.children.length>12)log.lastChild.remove()
    timeout=setTimeout(stop,6500)
   }
   jobs.onerror=events.onerror=e=>{if(workers.includes(e.currentTarget))fail()}
   timeout=setTimeout(fail,12000)
   events.postMessage({events:detail.events},[channel.port2])
   jobs.postMessage({jobs:detail.jobs},[channel.port1])
  }catch{fail()}
 }
 map.on('move',()=>{
  if(!active||!path)return
  if(map.getZoom()<14){
   clear()
   if(!origin)out.textContent='Zoom in to find a street approach.'
   return
  }
  render(performance.now())
 })
 map.on('styledata',()=>{if(active&&!streets.checked)end()})
 map.on('moveend',()=>{
  if(path&&!path.some(({geo})=>{
   const {x,y}=map.project(geo.toLngLat())
   return x>0&&x<box.clientWidth&&y>0&&y<box.clientHeight
  }))clear()
  place()
 })
 map.on('idle',()=>place(true))
 let settle
 map.on('sourcedata',e=>{
  if(!active||path||!office||e.sourceId!=='openmaptiles')return
  clearTimeout(settle)
  settle=setTimeout(place,350)
 })
 map.on('resize',()=>{if(path)render(performance.now());else place()})
 streets.addEventListener('change',start)
 box.addEventListener('endtour',end)
 window.addEventListener('cityroute',route)
 window.addEventListener('hashchange',()=>{if(active&&!document.body.hasAttribute('data-world'))route()})
 const chat=document.getElementById('bot')
 if(chat)new MutationObserver(()=>{
  if(!active)return
  if(chat.open&&tracking)map.stop()
  last=0
  if(path)render(performance.now())
 }).observe(chat,{attributes:true,attributeFilter:['open']})
 document.addEventListener('visibilitychange',()=>{last=0;if(path)render(performance.now());else place()})
 reduce.addEventListener('change',()=>render(performance.now()))
 route()
}
