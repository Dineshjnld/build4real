// The poster uses an orthographic camera. Project the catalog coordinates into
// the same viewBox so the pins stay registered at any screen size or pixel ratio.
const rad=Math.PI/180
const lat=-11*rad,tilt=8*rad
function project([longitude,latitude]){
 const a=(longitude-80)*rad,b=latitude*rad
 const east=Math.cos(b)*Math.sin(a)
 const north=Math.sin(b)*Math.cos(lat)-Math.cos(b)*Math.cos(a)*Math.sin(lat)
 return [
  540+438*(east*Math.cos(tilt)+north*Math.sin(tilt)),
  500-438*(north*Math.cos(tilt)-east*Math.sin(tilt))
 ]
}

function svg(tag,attributes){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value)
 return node
}

function pin(city,hub,projected,search,format){
 const [x,y]=projected
 const anchor=document.createElement('div')
 anchor.className='earth-anchor'
 anchor.dataset.place=city
 anchor.style.left=x/1080*100+'%'
 anchor.style.top=y/580*100+'%'
 const control=document.createElement('button')
 control.type='button'
 control.className='earth-marker'
 control.dataset.place=city
 const label=document.createElement('span'),count=document.createElement('small')
 label.textContent=city
 count.textContent=hub.jobs?format(hub.jobs,'jobs'):format(hub.companies,'companies')
 label.append(count)
 control.append(label)
 control.onclick=()=>search(city)
 anchor.append(control)
 return anchor
}

export function renderHorizon(hubs,tiles,search,format){
 const lines=document.getElementById('earth-paths'),lights=document.getElementById('earth-lights')
 const markers=document.getElementById('earth-places')
 for(const node of [lines,lights,markers])node.replaceChildren()
 const points=new Map()
 for(const city of ['Gurugram','Bengaluru','Hyderabad','Chennai','Mumbai','Pune','Jaipur','Delhi','Kolkata','Visakhapatnam']){
  const hub=hubs.get(city)
  if(!Array.isArray(hub?.point)||hub.point.length!==2||!hub.point.every(Number.isFinite))continue
  const coords=project(hub.point)
  points.set(city,coords)
  if(city==='Gurugram'||city==='Hyderabad')markers.append(pin(city,hub,coords,search,format))
 }
 // Decorative travel arcs. Only interactive pins carry directory counts.
 const orbits=[
  [[31.24,30.04],'Gurugram',146],[[55.27,25.20],'Hyderabad',108],
  [[103.82,1.35],'Bengaluru',108],[[139.69,35.68],'Hyderabad',202],
  [[116.4,39.9],'Gurugram',124],[[18.42,-33.92],'Mumbai',180],
  [[106.85,-6.21],'Chennai',92]
 ]
 function dot([cx,cy],size){
  const group=svg('g',{transform:'translate('+cx+' '+cy+')'})
  group.append(svg('circle',{r:size*4,fill:'url(#beacon)'}),svg('circle',{r:size,fill:'#ddfff8'}))
  lights.append(group)
  return group
 }
 for(const [i,[origin,city,rise]] of orbits.entries()){
  if(!points.has(city))continue
  const [x,y]=project(origin),[endX,endY]=points.get(city)
  const d='M'+x+' '+y+' Q'+((x+endX)/2)+' '+(Math.min(y,endY)-rise)+' '+endX+' '+endY
  lines.append(svg('path',{d,stroke:'url(#orbit-light)','stroke-width':1.2,opacity:.68}))
  if(i<5){
   const trace=svg('path',{d,class:'orbit-trace',pathLength:100})
   trace.style.animationDelay=(-i*.87)+'s'
   lines.append(trace)
  }
  dot([x,y],2.6)
 }
 const dots=new Map()
 for(const [name,coords] of points)dots.set(name,dot(coords,2.9))
 // Mirror a card's location on the globe without moving focus or starting a search.
 for(const tile of tiles){
  const dot=dots.get(tile.dataset.city)
  if(!dot)continue
  const highlight=()=>dot.classList.toggle('selected',tile.matches(':hover,:focus-visible'))
  for(const event of ['pointerenter','pointerleave','focus','blur'])tile.addEventListener(event,highlight)
 }
}
