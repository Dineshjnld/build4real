// Illustrative landscaping, light poles and roof equipment. Coordinates use
// the same local metre frame as the walkers. All repetitions share buffers.
import {traffic} from './hyd-traffic.js'
import * as T from './three.module.min.js'
export function detailStreet(map,origin,unit,path){
 const group=new T.Group(),batches=new Map(),matrix=new T.Matrix4()
 const local=p=>[(p.x-origin.x)/unit,(p.y-origin.y)/unit]
 function add(kind,x,y,z,w,h,d,color,angle=0){
  if(!batches.has(kind))batches.set(kind,[])
  matrix.makeRotationY(angle).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
  batches.get(kind).push([matrix.clone(),new T.Color(color)])
 }
 const blocks=[],seen=new Set(),shadows=[]
 const source=map.getStyle().layers.find(l=>l.type==='fill-extrusion'&&l['source-layer']==='building')?.source
 if(!source)return group
 function inside(points,x,z){
  let hit=false
  for(let i=1;i<points.length;i++){
   const [a,b]=points[i-1],[c,d]=points[i]
   if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit
  }
  return hit
 }
 for(const f of map.querySourceFeatures(source,{sourceLayer:'building'})){
  const g=f.geometry,h=Number(f.properties.render_height??f.properties.height??6)
  if(h<4||h>300)continue
  for(const polygon of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]){
   const points=polygon[0].map(p=>local(maplibregl.MercatorCoordinate.fromLngLat(p)))
   if(points.length<4||Math.hypot(...points[0])>390)continue
   const id=points[0].join()+':'+points.length
   if(seen.has(id))continue
   seen.add(id)
   blocks.push(points)
   // Project the silhouette away from the scene's directional light.
   const sx=h*.5,sz=-h*.625
   for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i]
    if((u-x)*sz-(v-z)*sx>=0)continue
    shadows.push(x,.06,z,u,.06,v,u+sx,.06,v+sz,x,.06,z,u+sx,.06,v+sz,x+sx,.06,z+sz)
   }
   if(polygon.length>1||blocks.length>160)continue
   const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
   const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2
   if(![[-6,-4],[6,-4],[6,4],[-6,4],[0,0]].every(([u,v])=>inside(points,x+u,z+v)))continue
   add('box',x,h+.8,z,9,1.6,5,0x81979c)
   add('box',x,h+1.7,z,9.4,.2,5.4,0xc8d6d7)
   for(const dx of [-2.3,2.3]){
    add('disk',x+dx,h+1.95,z,1.7,.32,1.7,0x405967)
    add('disk',x+dx,h+2.15,z,.6,.1,.6,0x96adb4)
   }
  }
 }
 if(shadows.length){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(shadows,3))
  const shadow=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x233f58,transparent:true,opacity:.18,side:T.DoubleSide,depthWrite:false}))
  group.add(shadow)
 }
 const route=path.map(p=>local(p.geo))
 let next=7,n=0
 for(let i=1;i<route.length;i++){
  const [x,z]=route[i-1],dx=route[i][0]-x,dz=route[i][1]-z,len=Math.hypot(dx,dz)
  if(!len)continue
  for(;next<len;next+=11){
   n++
   const side=n%2?1:-1,u=x+(dx*next+side*dz*6)/len,v=z+(dz*next-side*dx*6)/len
   if(blocks.some(r=>inside(r,u,v)))continue
   if(n%4===0){
    add('disk',u,3,v,.14,6,.14,0x435562)
    add('box',u,6,v,1.5,.25,.6,0xf5d498,Math.atan2(dx,dz))
   }else{
    const r=2.1+.55*Math.sin(n*17)
    add('disk',u,1.9,v,.23,3.8,.23,0x785d47)
    add('leaf',u,4,v,r,r*1.2,r,0x327763)
    add('leaf',u-.45,5,v+.3,r*.85,r,r*.85,n%3?0x77b96a:0x9cc578)
    add('shade',u+.9,.13,v-.6,r*1.3,.06,r,0x153e37)
   }
  }
  next-=len
 }
 for(const [kind,items] of batches){
  const geo=kind==='box'?new T.BoxGeometry():kind==='leaf'?new T.IcosahedronGeometry(1,1):new T.CylinderGeometry(1,1,1,12)
  const mat=kind==='shade'?new T.MeshBasicMaterial({transparent:true,opacity:.19,depthWrite:false}):new T.MeshLambertMaterial({flatShading:true})
  const mesh=new T.InstancedMesh(geo,mat,items.length)
  items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
  group.add(mesh)
 }
 traffic(map,source,local,group)
 return group
}
