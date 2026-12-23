const rad=Math.PI/180,earth=6371,limit=85.05112878
export const cityAliases={bangalore:'Bengaluru',blr:'Bengaluru',hyd:'Hyderabad',vizag:'Visakhapatnam',gurgaon:'Gurugram',bombay:'Mumbai','new delhi':'Delhi',madras:'Chennai'}
const codes={Amsterdam:'NL',Berlin:'DE','Buenos Aires':'AR',Cairo:'EG','Cape Town':'ZA',Dubai:'AE',Jakarta:'ID',Lagos:'NG',London:'GB',Manila:'PH','Mexico City':'MX','New York':'US',Paris:'FR','San Francisco':'US',Singapore:'SG',Sydney:'AU','São Paulo':'BR',Tokyo:'JP',Toronto:'CA'}
export function nation(label){
 if(!label||label==='Online'||label==='Unspecified')return ''
 return codes[label]||label.match(/, ([A-Z]{2}) · \d+$/)?.[1]||'IN'
}
// Cut the world at the largest empty longitude gap, then fit the remaining arc.
// Keep the familiar [-180,180] representation when there is a tie.
export function shortestInterval(longitudes){
 if(!longitudes.length||longitudes.some(x=>!Number.isFinite(x)||Math.abs(x)>180))throw new RangeError('Invalid longitudes')
 const values=[...longitudes].sort((a,b)=>a-b)
 let west=values[0],east=values.at(-1),gap=360+west-east
 for(let i=1;i<values.length;i++){
  const size=values[i]-values[i-1]
  if(size>gap){
   gap=size
   west=values[i]
   east=values[i-1]+360
  }
 }
 return west+east>360?[west-360,east-360]:[west,east]
}
export const nearestCopy=(lon,center)=>lon+360*Math.round((center-lon)/360)
export function withinViewport(point,{west,east,north,south}){
 if(!point||![west,east,north,south,...point].every(Number.isFinite))return false
 const [lon,lat]=point
 const wrapped=lon+360*Math.ceil((west-lon)/360)
 return lat>=south&&lat<=north&&wrapped<=(east<west?east+360:east)
}
export function longitudeWindows(west,east){
 if(!Number.isFinite(west)||!Number.isFinite(east))return []
 if(east<west)east+=360
 const span=east-west
 if(span>=360)return [[-180,180]]
 if(span<=0)return []
 const start=((west+180)%360+360)%360-180
 const end=start+span
 return end<=180?[[start,end]]:[[start,180],[-180,end-360]]
}
export function km(a,b){
 return 2*earth*Math.asin(Math.min(1,Math.sqrt(Math.sin((b[1]-a.lat)*rad/2)**2+
  Math.cos(a.lat*rad)*Math.cos(b[1]*rad)*Math.sin((b[0]-a.lon)*rad/2)**2)))
}
// Clip an unwrapped ring against one world edge, interpolating the seam.
function clip(ring,axis,bound,side){
 const out=[]
 let prev=ring.at(-1)
 for(const p of ring){
  const inside=side*(p[axis]-bound)>=0
  if(inside!==(side*(prev[axis]-bound)>=0)){
   const t=(bound-prev[axis])/(p[axis]-prev[axis])
   const cut=prev.map((v,i)=>v+t*(p[i]-v))
   cut[axis]=bound
   out.push(cut)
  }
  if(inside)out.push(p)
  prev=p
 }
 return out
}
export function circle({lat,lon,radius}){
 if(![lat,lon,radius].every(Number.isFinite)||Math.abs(lon)>180||Math.abs(lat)>limit||radius<1||radius>500)
  throw new RangeError('Invalid search area')
 const r=radius/earth,phi=lat*rad
 const ring=Array.from({length:144},(_,i)=>{
  const a=-2*Math.PI*i/144
  const y=Math.asin(Math.sin(phi)*Math.cos(r)+Math.cos(phi)*Math.sin(r)*Math.cos(a))
  const x=lon+Math.atan2(Math.sin(a)*Math.sin(r)*Math.cos(phi),Math.cos(r)-Math.sin(phi)*Math.sin(y))/rad
  return [x,y/rad]
 })
 const parts=[]
 for(const shift of [0,-360,360]){
  let points=ring.map(([x,y])=>[x+shift,y])
  for(const edge of [[0,-180,1],[0,180,-1],[1,-limit,1],[1,limit,-1]])points=clip(points,...edge)
  if(points.length>2)parts.push([[...points,points[0]]])
 }
 const dy=r/rad,dx=Math.asin(Math.sin(r)/Math.cos(phi))/rad
 const bounds=[[Math.max(-180,lon-dx),Math.max(-limit,lat-dy)],[Math.min(180,lon+dx),Math.min(limit,lat+dy)]]
 return {geometry:{type:'MultiPolygon',coordinates:parts},bounds,clipped:parts.length>1||Math.abs(lat)+dy>limit}
}
