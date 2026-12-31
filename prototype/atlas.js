import {installCity} from './assets/city.js'
import {installOfficeList} from './assets/hyderabad.js'
import {placeLabels,cityPhoto} from './assets/place-labels.js'
import {companyIcon} from './assets/company-icon.js'
let refreshLabels=()=>{}
import {circle,km,shortestInterval,nearestCopy} from './assets/geo.js'
// Sample markers and owner-selected project hubs never use visitor location.
export const cities=fetch('/assets/hubs.json').then(r=>r.json()).catch(()=>({}))
let groups=[],ready=false,focusCity,focusPin
let indiaMode=false
let countryView=null
let pair=null,pairPins=[]
export function clearPair(){
 const hadPair=!!pair
 pair=null
 pairPins.forEach(pin=>pin.remove())
 pairPins=[]
 if(map?.getLayer('city-link'))map.removeLayer('city-link')
 if(map?.getSource('city-link'))map.removeSource('city-link')
 if(hadPair){lastDraw='';positionPins()}
}
function paintPair(){
 if(!pair||!ready||!map.isStyleLoaded()||map.getSource('city-link'))return
 const coordinates=pair.locations.map(l=>l.point)
 if(Math.abs(coordinates[0][0]-coordinates[1][0])>180)return
 map.addSource('city-link',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates}}})
 map.addLayer({id:'city-link',type:'line',source:'city-link',paint:{'line-color':'#375dd6','line-width':2,'line-dasharray':[3,3]}})
}
export function fitPair(locations,select){
 resetDistrict()
 clearPair()
 focusCity=null
 focusPin?.remove()
 pair={locations,select}
 if(!map||!ready)return
 markers.forEach(m=>m.remove())
 markers=[]
 pinCache.clear()
 paintPair()
 const bounds=new maplibregl.LngLatBounds()
 locations.forEach(({city,point},i)=>{
  bounds.extend(point)
  const pin=document.createElement('button')
  pin.type='button'
  pin.className='pin pair-pin'
  pin.textContent=(i?'B · ':'A · ')+city.split(', ')[0]
  pin.title=city
  pin.setAttribute('aria-label','Explore '+city)
  pin.onclick=()=>select(city)
  pairPins.push(new maplibregl.Marker({element:pin,anchor:i?'top':'bottom'}).setLngLat(point).addTo(map))
 })
 map.fitBounds(bounds,{padding:{top:92,right:65,bottom:110,left:65},maxZoom:detail?14:9,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:500})
 document.getElementById('map-state').textContent='A · '+locations[0].city+'   /   B · '+locations[1].city
}
export function focusCountry(entry){
 resetDistrict()
 clearPair()
 countryView=entry
 focusCity=null;focusPin?.remove()
 syncMap(latest,active,draw)
 if(ready)reset()
}
let range=null,paintedRange
function paintRange(){
 if(!ready||!map?.isStyleLoaded())return
 paintedRange=range
 if(!range){
  if(map.getLayer('search-edge'))map.removeLayer('search-edge')
  if(map.getLayer('search-area'))map.removeLayer('search-area')
  if(map.getSource('search-radius'))map.removeSource('search-radius')
  return
 }
 const data={type:'Feature',properties:{},geometry:circle(range).geometry}
 const existing=map.getSource('search-radius')
 if(existing){existing.setData(data);return}
 map.addSource('search-radius',{type:'geojson',data})
 map.addLayer({id:'search-area',source:'search-radius',type:'fill',paint:{'fill-color':'#0b8c73','fill-opacity':0.14}})
 map.addLayer({id:'search-edge',source:'search-radius',type:'line',paint:{'line-color':'#0f6456','line-width':2,'line-dasharray':[3,2]}})
}
export function drawRange(place,radius){
 range=place?{lat:place.lat,lon:place.lon,name:place.name,radius}:null
 if(!ready)return
 paintRange()
 if(!range)return
 const {bounds,clipped}=circle(range)
 map.fitBounds(bounds,{padding:65,maxZoom:detail?15:9,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:540})
 document.getElementById('map-state').textContent=place.name+' · '+radius+' km'+(clipped?' · Clipped at map edge':'')
}
export function indiaView(enabled){
 resetDistrict()
 clearPair()
 indiaMode=enabled
 drawRange(null)
 focusCity=null
 focusPin?.remove()
 syncMap(latest,active,draw)
 if(!map||!ready)return
 reset()
}
const streets=document.getElementById('streets'),info=document.getElementById('street-info')
const disclosure=info.textContent
const layers=streets.closest('details')
document.addEventListener('pointerdown',event=>{
 if(layers.open&&!layers.contains(event.target))layers.open=false
})
layers.addEventListener('focusout',event=>{
 if(event.relatedTarget&&!layers.contains(event.relatedTarget))layers.open=false
})
document.addEventListener('keydown',event=>{
 if(layers.open&&event.key==='Escape'&&!document.querySelector('dialog[open]')){
  layers.open=false
  layers.querySelector('summary').focus({preventScroll:true})
  event.stopPropagation()
 }
})
const tilt=document.getElementById('tilt'),scan=document.getElementById('landmark-scan')
const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?0:650
let highlightCompany=null,districtRows=[],districtPins=[],districtKey='',openCompany,openGroup,districtIndex,districtSource=''
function resetDistrict(){
 districtPins.forEach(pin=>pin.remove())
 districtPins=[]
 districtKey=''
}
export function syncDistricts(rows,open,group){
 districtRows=rows
 openCompany=open
 openGroup=group
 const source=JSON.stringify(rows.map(s=>[s.city,s.name,s.mapPoint,s.matches]))
 if(source!==districtSource){
  districtSource=source
  districtIndex=null
  resetDistrict()
 }
 paintDistricts()
}
function paintDistricts(){
 const active=detail&&ready&&!pair&&map.getZoom()>=9&&districtRows.length>0
 if(focusPin)focusPin.getElement().hidden=!!active&&districtRows.some(s=>s.city===focusCity?.city)
 if(!active){
  if(districtPins.length)resetDistrict()
  return
 }
 if(!districtIndex)districtIndex=new Supercluster({radius:58,maxZoom:17,extent:512}).load(
  districtRows.map((s,i)=>({type:'Feature',properties:{i},geometry:{type:'Point',coordinates:s.mapPoint}})))
 // Keep identical and shared area coordinates grouped even at maximum zoom.
 const zoom=Math.min(17,Math.floor(map.getZoom()))
 const features=districtIndex.getClusters(map.getBounds().toArray().flat(),zoom)
 const key=JSON.stringify([zoom,...features.map(f=>f.properties.cluster?'c'+f.id:f.properties.i)])
 if(key===districtKey)return
 resetDistrict()
 districtKey=key
 districtPins=features.map(f=>{
  const {cluster,cluster_id,point_count,i}=f.properties
  const point=f.geometry.coordinates
  const el=document.createElement('button')
  el.className='district-marker '+(cluster?'company-cluster':'company-dot')
  el.type='button'
  el.dataset.companyCount=String(point_count||1)
  if(cluster){
   el.textContent=String(point_count)
   el.title=point_count+' companies · Browse this area'
   const rows=districtIndex.getLeaves(cluster_id,Infinity).map(leaf=>districtRows[leaf.properties.i])
   const selected=rows.find(s=>highlightCompany?.name===s.name&&highlightCompany?.city===s.city)
   if(selected)el.dataset.name=selected.name
   companyIcon(selected||rows[0],el,selected?[selected]:rows)
   el.onclick=()=>{
    const target=Math.min(17,districtIndex.getClusterExpansionZoom(cluster_id))
    const zoomIn=target>map.getZoom()&&rows.some(s=>String(s.mapPoint)!==String(rows[0].mapPoint))?
     ()=>map.easeTo({center:point,zoom:target+.2,duration:motion()}):null
    openGroup(rows,'Companies in this area',zoomIn)
   }
  }else{
   const s=districtRows[i]
   el.textContent=s.name.slice(0,2).toUpperCase()
   el.title=s.name+' · '+(s.district?.area||s.lead?.area||s.city)+' · Approximate area'
   el.dataset.name=s.name
   el.dataset.matches=String(s.matches)
   if(s.matches)el.title+=' · '+s.matches+' matching city roles'
   companyIcon(s,el)
   el.onclick=()=>openCompany(s)
  }
  if(highlightCompany&&el.dataset.name===highlightCompany.name)el.classList.add('selected-company')
  el.setAttribute('aria-label',el.title)
  return new maplibregl.Marker({element:el,anchor:'center',subpixelPositioning:true}).setLngLat(point).addTo(map)
 })
}
function streetControls(on){
 tilt.hidden=scan.hidden=!on
 scan.disabled=true
 if(!on){
  resetDistrict()
  tilt.setAttribute('aria-pressed','false')
  map.setPitch(0)
 }
}
tilt.onclick=()=>{
 const enabled=tilt.getAttribute('aria-pressed')!=='true'
 tilt.setAttribute('aria-pressed',String(enabled))
 try{localStorage.setItem('b4r-tilt',enabled?'on':'off')}catch{}
 map.easeTo({pitch:enabled?32:0,duration:motion()})
}
scan.onclick=()=>{
 const dialog=document.getElementById('landmark-dialog'),list=document.getElementById('landmarks')
 const center=map.getCenter(),origin={lat:center.lat,lon:center.lng}
 const unique=new Map()
 const layers=map.getStyle().layers.filter(l=>l['source-layer']==='poi').map(l=>l.id)
 const features=map.isStyleLoaded()&&layers.length?map.queryRenderedFeatures({layers}):[]
 for(const f of features){
  const name=f.properties['name:en']||f.properties.name
  if(!name||f.geometry.type!=='Point')continue
  const point=f.geometry.coordinates,d=km(origin,point)
  if(!unique.has(name)||unique.get(name).d>d)unique.set(name,{point,name,d,kind:f.properties.class})
 }
 list.replaceChildren()
 for(const {point,name,d,kind} of [...unique.values()].sort((a,b)=>a.d-b.d).slice(0,10)){
  const b=document.createElement('button')
  b.textContent=name+' · '+(kind||'Place')+' · '+(d<1?Math.round(d*1000)+' m':d.toFixed(1)+' km')
  b.onclick=()=>{
   dialog.close()
   map.easeTo({center:point,zoom:Math.max(16,map.getZoom()),duration:motion()})
   document.getElementById('map-state').textContent=name
  }
  list.append(b)
 }
 document.getElementById('landmark-note').textContent=unique.size?'Visible OpenStreetMap places by straight-line distance. Select one to centre the map.':'No named places visible yet. Zoom in or wait for streets to load, then scan again.'
 dialog.showModal()
}
export function exploreDistrict(company){
 if(!ready)return
 if(!detail)switchStyle(true)
 if(!detail||focusCity?.city!==company.city)return
 highlightCompany=company
 districtKey=''
 const {point,area}=company.district||company.lead
 document.getElementById('map-state').textContent=(area||company.city)+' · Approximate area'
 map.flyTo({center:point,zoom:14.5,duration:motion()})
}
let localStyle,overviewStyle,detail=false,attempt=0,streetRequested=false
// A private map uses only the existing local sources in both themes. Clone
// paint properties so that Discover and other previews retain their palette.
function previewStyle(target){
 if(target!=='desk'||!document.body.classList.contains('night-workspace'))return localStyle
 const paint={water:{'background-color':'#0b1c33'},land:{'fill-color':'#263b56'},
  coast:{'line-color':'#6686a5'},boundaries:{'line-color':'#536b87'}}
 return {...localStyle,layers:localStyle.layers.map(layer=>({...layer,paint:{...layer.paint,...paint[layer.id]}}))}
}
let previewMap,previewPins=[],refreshPreview,previewHost='brief'
function clearCluster(){
 const panel=document.getElementById(previewHost+'-cluster')
 panel.hidden=true
 panel.replaceChildren()
}
export function clearPreview(){
 clearCluster()
 const host=document.getElementById(previewHost+'-atlas')
 if(host){delete host.dataset.ready;delete host.dataset.loading}
 refreshPreview=null
 previewPins.forEach(pin=>pin.remove())
 previewPins=[]
 previewMap?.remove()
 previewMap=null
}
export function onMapStartup(refresh,signal){
 startMap()
 if(ready||box.hidden)return false
 box.addEventListener('atlasready',refresh,{once:true,signal})
 return true
}
export function shortlistViewport(){
 if(!previewMap)return null
 const bounds=previewMap.getBounds()
 return {west:bounds.getWest(),east:bounds.getEast(),south:bounds.getSouth(),north:bounds.getNorth()}
}
export function previewCities(rows,selected,onPick,keepView=false,target='brief'){
 if(previewHost!==target){
  clearPreview()
  previewHost=target
 }
 const host=document.getElementById(target+'-atlas')
 host.hidden=true
 if(!ready||!rows.length){clearPreview();return}
 host.hidden=false
 try{
  if(!previewMap){
   host.dataset.loading='true'
   previewMap=new maplibregl.Map({container:host,style:previewStyle(target),renderWorldCopies:true,minZoom:-1,
    scrollZoom:false,dragRotate:false,pitchWithRotate:false,maxZoom:8,attributionControl:false})
   previewMap.addControl(new maplibregl.AttributionControl({compact:true}))
   previewMap.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
   previewMap.on('moveend',()=>refreshPreview?.())
   previewMap.on('resize',()=>refreshPreview?.(true))
   previewMap.on('dragstart',clearCluster)
   placeLabels(previewMap,host,()=>false)
  }
  previewMap.resize()
  delete host.dataset.ready
  const current=previewMap
  current.once('idle',()=>{
   if(previewMap===current){host.dataset.ready='true';delete host.dataset.loading}
  })
  // If the renderer never reaches idle, leave list and map controls usable.
  if(host.dataset.loading)setTimeout(()=>{if(previewMap===current)delete host.dataset.loading},4000)
  clearCluster()
  const fit=locations=>{
   const bounds=new maplibregl.LngLatBounds()
   const [west,east]=shortestInterval(locations.map(row=>row.point[0]))
   for(const {point:[lon,lat]} of locations)bounds.extend([nearestCopy(lon,(west+east)/2),lat])
   current.fitBounds(bounds,{padding:{top:36,bottom:52,left:34,right:74},maxZoom:6,duration:0})
  }
  const ordered=selected?rows.filter(r=>r.city===selected):rows
  refreshPreview=(resized=false)=>{
   if(resized&&target==='desk'&&ordered.length)fit(ordered)
   previewPins.forEach(pin=>pin.remove())
   const groups=[]
   for(const row of ordered){
    const [lon,lat]=row.point
    const {x,y}=current.project([current.getRenderWorldCopies()?nearestCopy(lon,current.getCenter().lng):lon,lat])
    if(x<21||x>host.clientWidth-21||y<21||y>host.clientHeight-21||
       (x>host.clientWidth-64&&(y<93||y>host.clientHeight-55)))continue
    const group=groups.find(g=>Math.hypot(g.x-x,g.y-y)<46)
    if(group)group.rows.push(row)
    else groups.push({x,y,rows:[row]})
   }
   previewPins=groups.map(({rows:members})=>{
   const {city,point}=members[0]
   const count=members.reduce((n,row)=>n+row.count,0)
   const pin=document.createElement('button')
   pin.className='match-pin'
   pin.type='button'
   pin.textContent=count
   const grouped=members.length>1
   if(!grouped&&(target==='watch'||target==='desk'||host.closest('.map-mode'))){
    const label=document.createElement('span')
    label.textContent=city.split(', ')[0]
    label.setAttribute('aria-hidden','true')
    pin.append(' ',label)
   }
   pin.classList.toggle('grouped',grouped)
   pin.title=(grouped?'Explore '+members.length+' cities':city)+' · '+count+(count===1?' match':' matches')
   pin.setAttribute('aria-label',pin.childElementCount?count+' '+city+(count===1?' match':' matches'):pin.title)
   pin.setAttribute('aria-pressed',String(selected===city))
   pin.onclick=()=>{
    if(!grouped)return onPick(city===selected?'':city)
    fit(members)
    const panel=document.getElementById(previewHost+'-cluster')
    panel.replaceChildren(...members.map(row=>{
     const choice=document.createElement('button')
     choice.type='button'
     choice.textContent=row.city+' · '+row.count
     choice.onclick=()=>onPick(row.city)
     return choice
    }))
    panel.hidden=false
    panel.firstChild.focus({preventScroll:true})
   }
   return new maplibregl.Marker({element:pin}).setLngLat(point).addTo(current)
   })
   requestAnimationFrame(()=>{if(previewMap===current)layoutLabels(host)})
  }
  if(!keepView)fit(ordered)
  refreshPreview()
 }catch{clearPreview();host.hidden=true}
}
// Retain the provider's roads, building extrusions, attribution and zoom stops.
// A quieter base keeps the foreground opportunity counts legible.
function streetPalette(style){
 const fills={water:'#c5def4',park:'#d4eadf',landcover_wood:'#cde6da',landcover_grass:'#e1eddc',landuse_residential:'#e8e9f0'}
 style.layers=style.layers.filter(layer=>layer.id!=='natural_earth'&&layer.type!=='background')
 for(const layer of style.layers){
  const {id,paint,layout}=layer
  layer.minzoom=Math.max(layer.minzoom||0,streetZoom)
  if(!paint)continue
  if(layer.type==='fill'&&Object.hasOwn(fills,id))paint['fill-color']=fills[id]
  if(layer.type==='line'&&layer['source-layer']==='boundary')paint['line-color']='#94a8bb'
  if(layer.type==='symbol'&&layer['source-layer']==='place'&&layout){
   layout['text-field']=['coalesce',['get','name:en'],['get','name:latin'],['get','name']]
   paint['text-color']=id.startsWith('label_country')?'#73839a':'#435775'
   paint['text-halo-color']='#ffffff'
   paint['text-halo-width']=1.4
  }
 }
 // Keep the same overview when returning from a city, even with a slow tile service.
 return {...style,sources:{...style.sources,...overviewStyle.sources},layers:[...overviewStyle.layers,...style.layers]}
}
const streetZoom=6
function switchStyle(enabled,failed=false,initial=false){
 ++attempt
 detail=enabled
 streets.checked=enabled
 streetControls(enabled)
 if(!enabled){
  if(streetRequested)map.setStyle(overviewStyle,{diff:false})
  streetRequested=false
  map.setMaxZoom(9)
  info.textContent=failed?'Street detail unavailable. Using the local map.':disclosure
 }else{
  map.setMaxZoom(18)
  if(initial){
   tilt.setAttribute('aria-pressed','true')
   map.setPitch(32)
  }
  info.textContent='OpenFreeMap streets on at city zoom. '+disclosure
  loadStreets()
 }
 if(focusCity)flyCity(focusCity.city,focusCity.point)
}
// Discovery starts on the bundled map. Only request the street style at city zoom.
async function loadStreets(){
 scan.hidden=!detail||map.getZoom()<12
 if(!detail||streetRequested||map.getZoom()<streetZoom)return
 streetRequested=true
 const n=attempt
 info.textContent='Loading OpenFreeMap streets…'
 try{
  const r=await fetch('https://tiles.openfreemap.org/styles/liberty',{credentials:'omit',signal:AbortSignal.timeout(18000)})
  if(!r.ok)throw Error()
  const style=await r.json()
  if(n!==attempt)return
  map.setStyle(streetPalette(style),{diff:false})
  map.once('idle',()=>{if(n===attempt)info.textContent='OpenFreeMap streets on. Turn off to return to the local map.'})
 }catch{if(n===attempt)switchStyle(false,true)}
}
function companyCamera(city,point){
 const rows=districtRows.filter(s=>s.city===city)
 if(!detail||rows.length<15)return {center:point,zoom:detail?11:5}
 // Frame the main business areas, keeping outliers accessible by panning or search.
 const band=axis=>{
  const points=rows.map(s=>s.mapPoint[axis]).sort((a,b)=>a-b)
  const cut=Math.floor(points.length*.025)
  return [points[cut],points[points.length-1-cut]]
 }
 const [west,east]=band(0),[south,north]=band(1)
 const width=Math.max(160,box.clientWidth-116),height=Math.max(150,box.clientHeight-140)
 const span=Math.max((east-west)/width,(north-south)/height/Math.cos(point[1]*Math.PI/180))
 const zoom=Math.max(9,Math.min(11.4,Math.log2(360/(512*span))))
 return {center:[(west+east)/2,(south+north)/2],zoom}
}
export function flyCity(city,point){
 if(document.body.hasAttribute('data-world'))return
 box.dispatchEvent(new Event('endtour'))
 highlightCompany=null
 resetDistrict()
 clearPair()
 focusCity=city?{city,point}:null
 focusPin?.remove()
 syncMap(latest,active,draw)
 if(!map||!ready)return
 if(!city)return reset()
 map.flyTo({...companyCamera(city,point),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:1100})
 const label=document.createElement('span')
 label.className='pin'
 label.textContent=city.split(', ')[0]
 label.classList.add('focus-name')
 focusPin=new maplibregl.Marker({element:label,anchor:'bottom'}).setLngLat(point).addTo(map)
 document.getElementById('map-state').textContent=detail&&districtRows.some(s=>s.city===city)?city+' · Approximate areas':'City centre · '+city
}
export async function syncCommunity(rows,choose){
 const catalog=await cities
 const previous=groups.map(g=>g.city).join('|')
 const totals=new Map()
 for(const row of rows){
  if(!Object.hasOwn(catalog,row.hub))continue
  const entry=totals.get(row.hub)||{count:0,projects:0,roles:0,companies:0}
  if(row.kind==='company')entry.companies++
  if(row.kind==='role')entry.roles++
  entry.count++
  if(!row.kind)entry.projects++
  totals.set(row.hub,entry)
 }
 groups=Array.from(totals,([city,counts])=>({city,point:catalog[city],choose,...counts}))
 groups.sort((a,b)=>a.city.localeCompare(b.city))
 syncMap(latest,active,draw)
 if(ready&&!pair&&!focusCity&&!range&&!countryView)overviewLabel()
 if(ready&&!pair&&!focusCity&&!indiaMode&&previous!==groups.map(g=>g.city).join('|'))reset(true)
}
const hubs={
 Fieldnote:{city:'Nairobi',point:[36.82,-1.29]},
 Harbor:{city:'Lisbon',point:[-9.14,38.72]},
 Waymark:{city:'Kathmandu',point:[85.32,27.71]},
 'Field Station':{city:'Helsinki',point:[24.94,60.17]}
}
let pointMarker
export function markPoint(point){
 pointMarker?.remove()
 if(!point||!map||!ready)return
 const el=document.createElement('span')
 el.className='point-marker'
 el.setAttribute('aria-hidden','true')
 pointMarker=new maplibregl.Marker({element:el}).setLngLat([point.lon,point.lat]).addTo(map)
}
let map,draw,markers=[],latest=[],active
let fitOverview=false,resizeFrame=0
const box=document.getElementById('atlas')
const water='#b8dcf6',land='#f9f9f3',coast='#97bdcd'
const home={center:[38,33],zoom:1.6}
function fitIndia(){
 const narrow=box.clientWidth<520
 const padding={top:narrow?37:24,bottom:narrow?78:56,left:narrow?20:44,right:narrow?20:44}
 map.fitBounds([[66,6],[97.5,36]],{padding,duration:0})
}
let index,points=[],lastDraw='',generation=0,indexKey=''
const pinCache=new Map()
// A city can be represented by its surrounding cluster at this zoom.
// Previewing a list result never changes the camera or the selected area.
const representedCities=new WeakMap()
let flight
export function flyScout(cities){
 flight?.cancel()
 const host=document.querySelector('#map-work .geo')
 const rect=host.getBoundingClientRect()
 if(!rect.width||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const frames=[]
 for(const marker of markers){
  const pin=marker.getElement()
  if(!representedCities.get(pin)?.some(city=>cities.has(city)))continue
  const box=pin.getBoundingClientRect()
  const x=box.left-rect.left+box.width/2-17,y=box.top-rect.top-36
  if(!box.width||x<0||y<0||x>rect.width-36||y>rect.height-36)continue
  frames.push({transform:'translate('+x+'px,'+y+'px)',opacity:1})
  if(frames.length===4)break
 }
 if(!frames.length)return
 const icon=document.createElement('img')
 icon.src='assets/scout-compass.svg'
 icon.alt=''
 icon.className='scout-flight'
 host.append(icon)
 flight=icon.animate([{transform:'translate(14px,50px)',opacity:0},...frames,
  {...frames.at(-1),opacity:0}],{duration:650*(frames.length+1),easing:'ease-in-out'})
 flight.finished.then(()=>icon.remove(),()=>icon.remove())
}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>flight?.cancel())
window.addEventListener('hashchange',()=>flight?.cancel())
let previewCitiesSet=new Set()
const hint=document.createElement('div')
hint.className='hub-hint';hint.hidden=true;hint.setAttribute('aria-hidden','true')
box.after(hint)
function hideHint(){hint.hidden=true}
function describePin(element,rows){
 if(map.isMoving()||!rows.length)return
 const frame=box.getBoundingClientRect(),pin=element.getBoundingClientRect()
 const summary=document.createElement('div')
 const name=document.createElement('strong'),note=document.createElement('span')
 const [first]=rows
 name.textContent=first.city+(rows.length>1?' + '+(rows.length-1)+' more':'')
 note.textContent=rows.length===1?first.label.split(' · ').slice(1).join(' · ')||first.count+' listings':
  rows.slice(1,4).map(g=>g.city).join(', ')+(rows.length>4?'…':'')
 summary.append(name,note)
 const photo=cityPhoto(first.city)
 hint.replaceChildren(...(photo?[photo,summary]:[summary]))
 hint.hidden=false
 const x=pin.left-frame.left+(pin.width-hint.offsetWidth)/2
 const y=pin.top-frame.top-hint.offsetHeight-12
 hint.style.left=Math.max(8,Math.min(x,frame.width-hint.offsetWidth-8))+'px'
 hint.style.top=(y>6?y:pin.bottom-frame.top+12)+'px'
}
function pinEvents(button,rows){
 button.onpointerenter=e=>{if(e.pointerType!=='touch')describePin(button,rows)}
 button.onfocus=()=>{if(button.matches(':focus-visible'))describePin(button,rows)}
 button.onpointerleave=button.onblur=hideHint
 button.onkeydown=e=>{if(e.key==='Escape')hideHint()}
}
function previewed(element){
 return !!previewCitiesSet.size&&!!representedCities.get(element)?.some(c=>previewCitiesSet.has(c))
}
export function previewHub(city=''){
 previewCitiesSet=new Set(Array.isArray(city)?city:city?[city]:[])
 for(const pin of pinCache.values()){
  const element=pin.getElement()
  element.classList.toggle('hub-preview',previewed(element))
 }
}
export function viewport(){
 if(!map||!ready||box.hidden)return null
 const bounds=map.getBounds()
 return {center:map.getCenter(),west:bounds.getWest(),east:bounds.getEast(),north:bounds.getNorth(),south:bounds.getSouth()}
}
export function syncMap(rows,selected,onChoose){
 latest=rows;active=selected;draw=onChoose
 if(!map)return
 points=groups.filter(g=>g.city!==focusCity?.city).map(g=>({...g,select:()=>g.choose(g.city),label:g.city+(g.projects?' volunteer openings, '+g.projects:' listings, '+g.count)}))
 for(const g of points)if(g.roles)g.label=g.city+' · '+g.roles+(g.roles===1?' matching role':' matching roles')
 if(!countryView&&document.getElementById('layer-demo').checked)for(const [name,h] of Object.entries(hubs)){
  const found=rows.filter(t=>t.project===name)
  if(found.length)points.push({...h,count:found.length,sample:true,select:()=>draw(found[0].id),label:name+' in '+h.city+', '+found.length+' tasks'})
 }
 for(const g of points)if(g.companies)g.label=g.city+' · '+g.companies.toLocaleString('en-IN')+(g.companies===1?' company':' companies')+(g.roles?' · '+g.roles+(g.roles===1?' role':' roles'):'')
 const nextKey=JSON.stringify(points.map(p=>[p.city,p.point,p.label,p.sample,p.count]))
 if(index&&indexKey===nextKey){positionPins();return}
 indexKey=nextKey
 index=new Supercluster({radius:34,maxZoom:8,extent:512}).load(points.map((p,i)=>({
  type:'Feature',geometry:{type:'Point',coordinates:p.point},properties:{i}
 })))
 generation++
 positionPins()
}
// Keep the geographic anchors fixed. Only the text can move or collapse.
function layoutLabels(host=box){
 const frame=host.getBoundingClientRect()
 const blocked=Array.from(host.parentElement.querySelectorAll('.hub-dot,.hub-cluster,.pin,.maplibregl-ctrl,.map-caption,#map-state,#area-scan,#map-controls,.street-option,.point-marker,#point-panel,#landmark-scan,.match-pin'),el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)
 const names=Array.from(host.querySelectorAll('.hub-dot span,.hub-cluster span,.match-pin span'),span=>({
  span,anchor:span.parentElement.getBoundingClientRect(),width:span.offsetWidth,height:span.offsetHeight
 }))
 for(const {span,anchor,width,height} of names){
  const cx=(anchor.left+anchor.right-width)/2,cy=(anchor.top+anchor.bottom-height)/2
  const options=new Map([['east',[anchor.right+7,cy]],['west',[anchor.left-width-7,cy]],
   ['north',[cx,anchor.top-height-7]],['south',[cx,anchor.bottom+7]]])
  // Prefer the last viable side so small camera changes do not flip labels.
  let placed=false
  const preferred=span.parentElement.classList.contains('hub-cluster')?'south':'east'
  for(const side of new Set([span.dataset.side||preferred,...options.keys()])){
   const [left,top]=options.get(side)
   const right=left+width,bottom=top+height
   if(left<frame.left+4||right>frame.right-4||top<frame.top+4||bottom>frame.bottom-4)continue
   if(blocked.some(r=>left<r.right+4&&right>r.left-4&&top<r.bottom+4&&bottom>r.top-4))continue
   blocked.push({left,top,right,bottom})
   span.dataset.side=side
   placed=true
   break
  }
  if(!placed)span.dataset.side=anchor.right+width+7>frame.right?'west':'east'
  span.classList.toggle('collapsed',!placed)
 }
}
function positionPins(){
 if(pair||!map||!index||!box.clientWidth)return
 const zoom=Math.floor(map.getZoom())
 const signature=[zoom,generation,detail,focusCity?.city,box.clientWidth,box.clientHeight,map.getZoom(),map.getPitch(),map.getBearing(),map.getCenter().lng,map.getCenter().lat].join('|')
 if(signature===lastDraw)return
 lastDraw=signature
 hideHint()
 const previous=new Set(markers)
 markers=[]
 const visible=new Set()
 const bounds=map.getBounds()
 const features=index.getClusters(bounds.toArray().flat(),zoom)
 const labels=[]
 for(const f of features){
  const {cluster,cluster_id,point_count,i}=f.properties
  const point=f.geometry.coordinates
  const projected=map.project(point)
  const key=cluster?'cluster:'+generation+':'+cluster_id:JSON.stringify([points[i].city,points[i].sample,point])
  visible.add(key)
  let marker=pinCache.get(key)
  const b=marker?.getElement()||document.createElement('button')
  b.type='button'
  if(cluster){
   const leaves=index.getLeaves(cluster_id,Infinity).map(l=>points[l.properties.i]).sort((a,b)=>b.count-a.count)
   representedCities.set(b,leaves.map(g=>g.city))
   const companies=leaves.reduce((sum,g)=>sum+(g.companies||0),0)
   const roles=leaves.reduce((sum,g)=>sum+(g.roles||0),0)
   const value=companies||roles||point_count
   const unit=companies?(companies===1?'company':'companies'):roles?(roles===1?'role':'roles'):'cities'
   const total=value.toLocaleString('en-IN')
   const title=total+' '+unit+(companies&&roles?' · '+roles+(roles===1?' role':' roles'):'')+' · Explore '+point_count+' cities: '+leaves.map(g=>g.city).join(', ')
   b.classList.add('hub-cluster')
   b.classList.toggle('hiring',roles>0)
   b.dataset.size=value>=1000?'large':value>=100?'medium':'small'
   if(b.title!==title){
    const caption=document.createElement('small')
    caption.textContent=' '+unit+' ';caption.className='sr'
    const region=document.createElement('span')
    region.textContent=leaves[0].city.split(', ')[0]+' +'+(point_count-1)
    b.replaceChildren(total,caption,region)
    b.title=title
    b.setAttribute('aria-description','Zoom in to explore '+leaves.map(g=>g.city).join(', '))
   }
   pinEvents(b,leaves)
   b.onclick=()=>{
    fitOverview=false
    const bounds=new maplibregl.LngLatBounds()
    for(const p of leaves)bounds.extend(p.point)
    const options={padding:{top:85,bottom:74,left:68,right:68},maxZoom:9}
    const camera=map.cameraForBounds(bounds,options)
    const expansion=index.getClusterExpansionZoom(cluster_id)
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:520
    // Fitting all leaves can leave the very same cluster on a narrow map.
    if(!camera||camera.zoom<expansion)map.easeTo({center:point,zoom:expansion,duration})
    else map.fitBounds(bounds,{...options,duration})
   }
  }else{
   const g=points[i]
   representedCities.set(b,[g.city])
   b.classList.add('hub-dot')
   b.classList.toggle('demo',!!g.sample)
   b.classList.toggle('hiring',!!g.roles)
   b.setAttribute('aria-label',g.label);b.title=g.label;b.onclick=()=>points[i].select()
   const name=g.city.split(', ')[0]
   const span=b.firstElementChild||document.createElement('span')
   span.textContent=name
   span.setAttribute('aria-hidden','true')
   if(!span.parentElement)b.append(span)
   pinEvents(b,[g])
  }
  b.classList.toggle('hub-preview',previewed(b))
  labels.push(projected)
  if(!marker){
   marker=new maplibregl.Marker({element:b,anchor:'center',subpixelPositioning:true}).setLngLat(point).addTo(map)
   // Use the count, unit and visible city label instead of MapLibre's generic name.
   if(cluster)b.removeAttribute('aria-label')
   pinCache.set(key,marker)
  }
  previous.delete(marker)
  markers.push(marker)
 }
 for(const m of previous)m.remove()
 for(const k of pinCache.keys())if(!visible.has(k))pinCache.delete(k)
 requestAnimationFrame(()=>{if(signature===lastDraw){layoutLabels();refreshLabels()}})
 if(zoom<streetZoom){
  const captions=map.getZoom()<2.45?[['CANADA',-85,54],['BRAZIL',-51,-10],['AFRICA',16,5],['ASIA',77,48],['EUROPE',24,52],['North Atlantic',-39,26],['Indian Ocean',75,-17],['South Atlantic',-18,-25],['AUSTRALIA',134,-25],['CHINA',102,35]]:
   [['INDIA',79,22],['PAKISTAN',66.7,29.5],['CHINA',96.5,34],['NEPAL',84,28.5],['MYANMAR',96,20.4],['SRI LANKA',81,7.6],['AFGHANISTAN',65,34.5],['BANGLADESH',90.2,24],['BHUTAN',90.4,27.5],['THAILAND',101,15],['IRAN',54,31],['OMAN',56.1,21.5],['Arabian Sea',66.8,14],['Bay of Bengal',88.6,13.4],['Indian Ocean',76,-3]]
  for(const [name,x,y] of captions){
   const projected=map.project([x,y])
   const half=name.length*4+9
   if(projected.x<half||projected.x>box.clientWidth-half||projected.y<62||projected.y>box.clientHeight-94||labels.some(l=>Math.abs(l.x-projected.x)<half+28&&Math.abs(l.y-projected.y)<32))continue
   const label=document.createElement('span')
   label.className=name===name.toUpperCase()?'map-caption':'map-caption ocean'
   label.setAttribute('aria-hidden','true');label.textContent=name
   markers.push(new maplibregl.Marker({element:label}).setLngLat([x,y]).addTo(map))
   labels.push(projected)
  }
 }
}
function overviewLabel(){
 const place=document.getElementById('country').value==='IN'?'India':'Worldwide'
 const unit=groups.some(g=>g.companies)?'Companies by city':groups.some(g=>g.roles)?'Roles by city':
  groups.length?groups.length+(groups.length===1?' city':' cities'):'Select a point'
 document.getElementById('map-state').textContent=place+' · '+unit
}
const reset=(animate=false)=>{
 if(!map||box.dataset.touring)return
 fitOverview=!countryView
 if(countryView){
  if(countryView.center)map.easeTo({center:countryView.center,zoom:4,duration:0})
  else map.jumpTo({center:[0,0],zoom:0})
  document.getElementById('map-state').textContent=countryView.name+(countryView.center?' · City overview':' · No indexed cities')
  return
 }
 overviewLabel()
 if(indiaMode||(!groups.length&&document.getElementById('country').value==='IN'))return fitIndia()
 const samples=document.getElementById('layer-demo').checked
 const bounds=groups.length&&!samples?new maplibregl.LngLatBounds(groups[0].point,groups[0].point):new maplibregl.LngLatBounds([-23,-12],[100,68])
 for(const g of groups)bounds.extend(g.point)
 const side=box.clientWidth<480?40:65
 if(box.clientWidth>2*side&&box.clientHeight>190)map.fitBounds(bounds,{maxZoom:5,padding:{left:side,right:side,top:75,bottom:112},duration:animate===true?motion():0})
}
function unavailable(){
 streets.disabled=true
 info.textContent='Street detail requires WebGL. City search still works.'
 box.hidden=true
 box.dispatchEvent(new Event('atlasready'))
 document.getElementById('map-controls').hidden=true
 document.getElementById('map-state').textContent='Map unavailable'
 const fallback=document.getElementById('map-fallback')
 if(fallback.hidden)installOfficeList(document.getElementById('fallback-offices'))
 fallback.hidden=false
 document.getElementById('city-tour').hidden=true
}
// A direct visit to a non-map route needs no WebGL context or world geometry.
// Discover and the workspace map share the same initialization.
let started=false
let mapLibrary
export function startMap(){
 if(started)return
 if(!window.maplibregl){
  if(!mapLibrary){
   mapLibrary=document.createElement('script')
   mapLibrary.src=new URL('./assets/maplibre-gl.js',import.meta.url).href
   mapLibrary.onload=()=>window.maplibregl?startMap():unavailable()
   mapLibrary.onerror=()=>{mapLibrary=null;unavailable()}
   document.head.append(mapLibrary)
  }
  return
 }
 started=true
 if(!window.maplibregl||!box)return unavailable()
 try{
 localStyle={version:8,sources:{land:{type:'geojson',data:new URL('assets/land.geojson',location.href).href,attribution:'Natural Earth · <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>' },borders:{type:'geojson',data:new URL('assets/borders.geojson',location.href).href}},layers:[
 {id:'water',type:'background',paint:{'background-color':water}},
 {id:'land',type:'fill',source:'land',paint:{'fill-color':land}},
 {id:'coast',type:'line',source:'land',paint:{'line-width':0.65,'line-color':coast}},
 {id:'boundaries',type:'line',source:'borders',paint:{'line-width':0.9,'line-color':'#c6d3e0'}}
 ]}
 const base=localStyle.layers.map(layer=>({...layer,id:'overview-'+layer.id}))
 base.at(-1).paint={'line-width':1.1,'line-color':'#98a5ac','line-opacity':.8}
 overviewStyle={version:8,sources:localStyle.sources,layers:base}
 map=new maplibregl.Map({container:box,style:overviewStyle,...home,renderWorldCopies:false,dragRotate:true,pitchWithRotate:true,attributionControl:false,maxZoom:9,scrollZoom:false,
 transformRequest(url){
  const u=new URL(url,location.href)
  if(u.origin!==location.origin&&(!detail||u.origin!=='https://tiles.openfreemap.org'))return {url:'data:,'}
  return {url,credentials:'omit'}
 }})
 if(indiaMode&&box.clientWidth)fitIndia()
 refreshLabels=placeLabels(map,box,()=>detail&&map.getZoom()>=streetZoom)
 map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right')
 map.on('moveend',positionPins)
 map.on('movestart',e=>{
  hideHint()
  scan.disabled=true
  if(e.originalEvent&&e.originalEvent.type!=='resize')fitOverview=false
 })
 map.on('dragstart',()=>{fitOverview=false})
 // Refit the automatic overview when the responsive map panel changes size.
 // A manual camera, city, comparison or radius takes precedence.
 map.on('resize',()=>{
  cancelAnimationFrame(resizeFrame)
  resizeFrame=requestAnimationFrame(()=>{
   if(ready&&fitOverview&&!pair&&!focusCity&&!range&&!countryView&&box.clientWidth)reset()
  })
 })
 map.on('idle',()=>{scan.disabled=!detail})
 map.on('idle',()=>{
  if(map.getZoom()>=streetZoom||map.getSource('relief')||!map.getLayer('overview-coast'))return
  // Load the Natural Earth relief only after the camera settles in the overview.
  map.addSource('relief',{type:'image',url:new URL('assets/south-asia.webp',location.href).href,
   coordinates:[[40,52],[124,52],[124,-10],[40,-10]]})
  map.addLayer({id:'overview-relief',type:'raster',source:'relief',maxzoom:streetZoom,
   paint:{'raster-fade-duration':0,'raster-opacity':['interpolate',['linear'],['zoom'],4.6,1,streetZoom,0]}},'overview-coast')
 })
 map.on('moveend',paintDistricts)
 map.on('idle',paintDistricts)
 map.on('resize',paintDistricts)
 map.on('zoomend',positionPins)
 map.on('zoomend',loadStreets)
 map.on('idle',positionPins)
 map.on('idle',paintPair)
 map.on('idle',()=>{if(range!==paintedRange||!!range!==!!map.getSource('search-radius'))paintRange()})
 map.on('style.load',()=>{if(range)drawRange(range,range.radius)})
 map.on('resize',positionPins)
 document.fonts.ready.then(()=>layoutLabels())
 map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-left')
 map.addControl(new maplibregl.ScaleControl({maxWidth:90,unit:'metric'}),'bottom-left')
 streets.disabled=true
 streets.onchange=()=>{
  try{localStorage.setItem('b4r-streets',streets.checked?'on':'off')}catch{}
  switchStyle(streets.checked)
 }
 map.on('error',e=>{if(e.sourceId==='land')unavailable();else if(detail&&e.sourceId==='openmaptiles')switchStyle(false,true)})
 map.once('load',()=>{
  ready=true;streets.disabled=false;reset()
  box.dispatchEvent(new Event('atlasready'))
  if(pair)fitPair(pair.locations,pair.select)
  else if(focusCity)flyCity(focusCity.city,focusCity.point)
  else if(indiaMode)indiaView(true)
  if(range)drawRange(range,range.radius)
  let useStreets=true,useTilt=false
  try{
   useStreets=localStorage.getItem('b4r-streets')!=='off'
   useTilt=localStorage.getItem('b4r-tilt')==='on'
  }catch{}
  if(useStreets)switchStyle(true,false,useTilt)
  installCity(map,box,streets,tilt,()=>reset(),()=>{fitOverview=false})
 })
 map.on('click',e=>{
  if(!e.originalEvent.target.closest('.district-marker,.pin,.hub-dot,.hub-cluster,.maplibregl-ctrl'))box.dispatchEvent(new CustomEvent('locate',{detail:{lat:e.lngLat.lat,lon:e.lngLat.lng}}))
 })
 document.getElementById('fit').onclick=()=>flyCity(null)
 document.getElementById('layer-demo').addEventListener('change',()=>{if(!focusCity)reset()})
 syncMap(latest,active,draw)
 }catch{unavailable()}
}
