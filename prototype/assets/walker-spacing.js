// Keep the scout on its route. Other walkers yield in screen space so the
// same separation applies when the camera tilts or two streets line up.
export function spaceWalkers(points,previous,dt,width=38,height=70){
 const placed=[]
 const decay=Math.exp(-Math.max(0,dt)/180)
 for(const [i,point] of points.entries()){
  let x=point.x+(previous[i]?.x||0)*decay
  let y=point.y+(previous[i]?.y||0)*decay
  for(let pass=0;pass<8;pass++){
   let clear=true
   for(const other of placed){
    const dx=(x-other.x)/width,dy=(y-other.y)/height
    const distance=Math.hypot(dx,dy)
    if(distance>=1)continue
    clear=false
    const side=i===1?1:-1
    // Turn into a passing lane when a head-on encounter would otherwise
    // keep pushing the same walker backwards along the street.
    const turn=Math.min(.32,(1-distance)*1.5)
    const angle=distance>.001?Math.atan2(dy,dx)+turn:(side>0?0:Math.PI)
    x=other.x+width*Math.cos(angle)
    y=other.y+height*Math.sin(angle)
   }
   if(clear)break
  }
  // A third walker can get trapped between two close neighbours.
  if(placed.some(p=>Math.hypot((x-p.x)/width,(y-p.y)/height)<.999)){
   const left=Math.min(...placed.map(p=>p.x))-width
   const right=Math.max(...placed.map(p=>p.x))+width
   x=Math.abs(left-x)<Math.abs(right-x)?left:right
  }
  previous[i]={x:x-point.x,y:y-point.y}
  placed.push({x,y})
 }
 return placed
}
