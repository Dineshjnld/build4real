import {longitudeWindows,nearestCopy} from './geo.js'
// Same-origin thumbnails only; each source and license is in cities/credits.txt.
const photographs=new Set(['Bengaluru','Chennai','Delhi','Gurugram','Hyderabad','Jaipur','Kakinada','Kolkata','Mumbai','Nellore','Noida','Pune','Tirupati','Vijayawada','Visakhapatnam'])
export function cityPhoto(city){
 if(!photographs.has(city))return null
 const img=new Image(48,40)
 img.alt='';img.decoding='async';img.loading='lazy'
 img.onerror=()=>img.remove()
 img.src=new URL(`cities/${city.toLowerCase()}.webp`,import.meta.url).href
 return img
}

// Passive place names use local GeoNames data and never represent listings.
export function placeLabels(map,box,streetDetail){
 const toggle=document.getElementById('layer-places')
 if(document.documentElement.hasAttribute('data-public-demo')){
  toggle.disabled=true
  toggle.checked=false
  toggle.closest('label')?.setAttribute('hidden','')
  return ()=>{}
 }
 const layer=document.createElement('div')
 layer.className='city-labels'
 layer.setAttribute('aria-hidden','true')
 box.append(layer)
 const metrics=document.createElement('canvas').getContext('2d')
 const cache=new Map()
 let version=0,timer,request
 function stop(){
  ++version
  clearTimeout(timer)
  request?.abort()
  layer.replaceChildren()
 }
 function layout(rows){
  const frame=box.getBoundingClientRect()
   const blocked=Array.from(box.parentElement.querySelectorAll('.match-pin,.match-pin span:not(.collapsed),.hub-dot,.hub-dot span:not(.collapsed),.hub-cluster,.hub-cluster span:not(.collapsed),.pin,.map-caption,.maplibregl-ctrl,#map-state,#map-controls,.street-option,#area-scan,.point-marker'),el=>el.getBoundingClientRect())
   .filter(r=>r.width&&r.height)
  const compact=frame.width<520
  const used=new Set()
  const frag=document.createDocumentFragment()
  const displayFixes={UEruemqi:'Ürümqi',UErümqi:'Ürümqi'}
  for(const [rawName,lon,lat,pop] of rows){
   const name=displayFixes[rawName]||rawName
   if(used.has(name)||name.length>28)continue
   const {x,y}=map.project([map.getRenderWorldCopies()?nearestCopy(lon,map.getCenter().lng):lon,lat])
    const size=(compact?10:11)+(pop>=1000000?1:0)
   const font=(pop>=1000000?630:510)+' '+size+'px Inter, sans-serif'
   metrics.font=font
   const width=metrics.measureText(name).width+13
   const left=frame.left+x-3,right=left+width,top=frame.top+y-9,bottom=top+18
   if(left<frame.left+8||right>frame.right-8||top<frame.top+6||bottom>frame.bottom-6)continue
   if(blocked.some(b=>left<b.right+15&&right>b.left-15&&top<b.bottom+10&&bottom>b.top-10))continue
   const el=document.createElement('span')
   el.style.font=font
   el.style.left=x+'px'
   el.style.top=y+'px'
   el.textContent=name
   frag.append(el)
   blocked.push({left,right,top,bottom})
   used.add(name)
    if(used.size>=(map.getZoom()<5?(compact?6:17):(compact?14:35)))break
  }
  layer.replaceChildren(frag)
 }
 function update(){
  stop()
  if(!toggle.checked||streetDetail()||map.getZoom()<3||map.isMoving()||!box.clientWidth||box.hidden)return
  const id=version
  timer=setTimeout(async()=>{
   const b=map.getBounds()
   const ranges=longitudeWindows(b.getWest(),b.getEast()).map(([west,east])=>[west,Math.max(-86,b.getSouth()),east,Math.min(86,b.getNorth())])
   if(!ranges.length)return
   const key=ranges.flat().map(n=>n.toFixed(4)).join(',')
   if(cache.has(key)){layout(cache.get(key));return}
   request=new AbortController()
   try{
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(4000)])
    const groups=await Promise.all(ranges.map(async bounds=>{
     const r=await fetch('http://127.0.0.1:8748/map-labels',{method:'POST',credentials:'omit',body:JSON.stringify({bounds}),signal})
     if(!r.ok)throw Error()
     const {labels}=await r.json()
     if(!Array.isArray(labels))throw Error()
     return labels
    }))
    if(id!==version)return
    const labels=groups.flat().sort((a,b)=>b[3]-a[3]).slice(0,200)
    if(cache.size>=16)cache.delete(cache.keys().next().value)
    cache.set(key,labels)
    layout(labels)
   }catch{ /* Context names are optional when the local service is unavailable. */ }
  },90)
 }
 map.on('movestart',stop)
 map.on('moveend',update)
 map.on('resize',update)
 map.on('style.load',update)
 toggle.addEventListener('change',update)
 map.once('remove',()=>{
  stop()
  layer.remove()
  toggle.removeEventListener('change',update)
 })
 document.fonts.ready.then(()=>{if(layer.isConnected)update()})
 return update
}
