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
function street(map,w,h){
 const layers=map.getStyle().layers.filter(l=>l.type==='line'&&l['source-layer']==='transportation').map(l=>l.id)
 if(!layers.length)return
 const nodes=new Map()
 function vertex(pt){
  if(pt.x<40||pt.x>w-40||pt.y<190||pt.y>h-76)return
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
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const bots=names.map((_,i)=>robot(i))
 const layer=document.createElement('div')
 layer.className='city-actors'
 const relay=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const trail=document.createElementNS(relay.namespaceURI,'polyline')
 relay.setAttribute('aria-hidden','true')
 relay.append(trail)
 layer.append(relay)
 layer.append(...bots)
 box.parentElement.append(layer)
 let path,frame,last=0,time=0,meeting=0,paused=false,active=false,workers=[],timeout,origin,placeName=''
 let draw
 import('./city-models.js').then(({createWalkers})=>{
  draw=createWalkers(map,layer,colors)
  if(path)render(performance.now())
 }).catch(()=>layer.classList.remove('models-ready'))
 const destination=document.createElement('div')
 destination.className='city-destination'
 destination.hidden=true
 layer.append(destination)
 let itinerary=[],visit=null,live=null,order=0,restUntil=0,lastDistance=-1
 const positions=[]
 function leave(){
  visit=null;live=null;lastDistance=-1;destination.hidden=true
  restUntil=time+3500
  bots.forEach((b,i)=>b.firstChild.textContent=names[i])
 }
 function begin(item,automatic){
  leave()
  meeting=0
  const code=[...item.id].reduce((n,c)=>(31*n+c.charCodeAt(0))>>>0,0)
  visit={item,automatic,ratio:.31+(code%39)/100,arrivedAt:null}
  destination.textContent='Virtual stop · '+item.label
  destination.hidden=false
  bots[0].firstChild.textContent='My agent'
 }
 window.addEventListener('cityqueue',({detail})=>{
  itinerary=detail
  if(visit?.automatic&&!detail.some(i=>visit.item.id===i.id))leave()
  if(active&&path&&!visit)render(performance.now())
 })
 window.dispatchEvent(new Event('cityready'))
 window.addEventListener('cityvisit',({detail})=>{
  if(!detail){leave();return}
  if(!active){window.dispatchEvent(new Event('citycancel'));return}
  stop()
  const hub=Object.hasOwn(sites,detail.city)?detail.city:'Bengaluru'
  if(city.value!==hub||!path){city.value=hub;start()}
  begin(detail,false)
  if(path)render(performance.now())
 })
 window.addEventListener('citypeer',({detail})=>{
  if(!visit||visit.automatic)return
  live=detail.present?detail:null
  bots[2].firstChild.textContent=live?(detail.host?'Applicant agent':'Host agent'):names[2]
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
   const target=i===0?goal:goal+Math.min(62,total*.18)
   const current=positions[i]??(i===0 ? .12 : .86)*total
   const delta=target-current
   positions[i]=reduce.matches?target:current+Math.sign(delta)*Math.min(Math.abs(delta),dt*.082)
  }
  const remaining=Math.abs(goal-positions[0])
  const here=locate(positions[0]).toLngLat()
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
   window.dispatchEvent(new CustomEvent('cityarrival',{detail:{id:visit.item.id,arrived:remaining<.01,metres,city:city.value}}))
  }
  if(remaining<.01){
   visit.arrivedAt??=time
   bots[0].firstChild.textContent=live?.ready?'In discussion':'At stop'
   if(visit.automatic&&time-visit.arrivedAt>4000)leave()
  }
 }
 function clear(){
  cancelAnimationFrame(frame)
  last=0
  layer.hidden=true
  draw?.(null)
  positions.length=0;lastDistance=-1
  if(visit&&!visit.automatic)window.dispatchEvent(new Event('citycancel'))
  path=null
 }
 function render(now){
  cancelAnimationFrame(frame)
  if(!active||document.hidden||!path){last=0;return}
  const move=!paused&&!reduce.matches
  layer.toggleAttribute('data-still',!move)
  const dt=last&&move?Math.min(150,now-last):0
  time+=dt
  last=now
  const total=path.at(-1).length
  if(!visit&&itinerary.length&&time>=restUntil&&!reduce.matches&&!workers.length&&(!meeting||time-meeting>6500)){
   const local=itinerary.filter(i=>i.city===city.value||i.city==='Online'||!Object.hasOwn(sites,i.city))
   if(local.length)begin(local[order++%local.length],true)
  }
  travelToStop(total,dt)
  const progress=meeting?Math.max(0,Math.min(1,(time-meeting)/1700,(meeting+5800-time)/1500)):0
  const mix=progress*progress*(3-2*progress)
  layer.hidden=false
  const anchors=[],feet=[]
  for(const [i,bot] of bots.entries()){
   const travel=(time*(.032+i*.004)/total+[.12,1.49,.86][i])%2
   const idle=1-Math.abs(1-travel)
   const u=idle*(1-mix)+mix*(.5+(i-1)*Math.min(.36,88/total))
   if(!visit||mix>0||i===1||i===2&&!live){
    const before=positions[i]??u*total
    positions[i]=mix>0?u*total:before+Math.sign(u*total-before)*Math.min(Math.abs(u*total-before),dt*.09)
   }
   const geo=locate(positions[i])
   const {x,y}=map.project(geo.toLngLat())
   const stagger=Math.max(0,255-total)*.18
   const offset=(i-1)*stagger*Math.sign(path.at(-1).pt.x-path[0].pt.x||1)
   bot.dataset.ground=String(y)
   bot.dataset.anchor=geo.x.toFixed(9)+','+geo.y.toFixed(9)
   feet.push(geo)
   anchors.push([x,y-18])
   bot.style.transform='translate3d('+Math.round(x+offset)+'px,'+Math.round(y)+'px,0) translate(-50%,-100%)'
   bot.style.zIndex=Math.round(y)
   bot.classList.toggle('walking',move&&mix<1&&!(i===0&&visit?.arrivedAt!=null))
   bot.classList.toggle('meeting',mix>.85||!!(live?.ready&&i!==1&&visit?.arrivedAt!=null))
  }
  const talking=live?.ready&&visit?.arrivedAt!=null&&Math.abs(positions[2]-positions[0])<=65
  draw?.(feet,mix,move,talking)
  relay.style.opacity=String(talking?1:mix)
  if(talking)trail.setAttribute('points',[anchors[0],anchors[2]].join(' '))
  if(mix)trail.setAttribute('points',anchors.join(' '))
  if(move)frame=requestAnimationFrame(render)
 }
 function place(){
  if(!active||!streets.checked||map.getZoom()<14||map.isMoving())return
  if(path)return
  if(!path){
   path=street(map,box.clientWidth,box.clientHeight)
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
  if(!origin)out.textContent=path?'Roaming preview · '+(placeName?'Near '+placeName:'Mapped streets'):'Loading routes · Pan or zoom if empty'
 }
 function stop(){
  clearTimeout(timeout)
  workers.forEach(w=>w.terminate())
  workers=[]
  run.textContent='Meet & scout'
  bots.forEach((b,i)=>b.firstChild.textContent=names[i])
 }
 function rendezvous(){
  if(path){
   const mid=path.find(p=>p.length>=path.at(-1).length/2)
   map.easeTo({center:mid.geo.toLngLat(),zoom:Math.min(map.getZoom(),16.5),
    duration:reduce.matches?0:850,offset:[0,55]})
  }
  meeting=time||1
 }
 window.addEventListener('citymatches',({detail})=>{
  if(!active||workers.length||meeting&&time-meeting<6500)return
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
 function end(){
  if(visit)window.dispatchEvent(new Event('citycancel'))
  leave();stop();clear();active=false;panel.hidden=true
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
  map.jumpTo({center:sites[city.value],zoom:16.35,pitch:53,bearing:-24})
  map.dragRotate.enable()
  map.touchZoomRotate.enableRotation()
  place()
 }
 function route(){
  const was=active
  start()
  if(was&&!active){map.jumpTo({pitch:0,bearing:0});tilt.setAttribute('aria-pressed','false');reset()}
 }
 city.onchange=start
 pause.onclick=()=>{
  paused=!paused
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
    rendezvous()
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
  if(map.getZoom()<14){clear();return}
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
 map.on('idle',place)
 map.on('resize',()=>{if(path)render(performance.now());else place()})
 streets.addEventListener('change',start)
 box.addEventListener('endtour',end)
 window.addEventListener('cityroute',route)
 window.addEventListener('hashchange',()=>{if(active&&!document.body.hasAttribute('data-world'))route()})
 document.addEventListener('visibilitychange',()=>{last=0;if(path)render(performance.now());else place()})
 reduce.addEventListener('change',()=>render(performance.now()))
 start()
}
