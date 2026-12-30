// Decorative traffic only. Sample mapped surface roads in metres. A single
// instanced draw handles every vehicle including glazing, tyres and lamps.
import * as T from './three.module.min.js'
export function traffic(map,source,local,group){
 const lanes=[],seen=new Set()
 for(const f of map.querySourceFeatures(source,{sourceLayer:'transportation'})){
  const p=f.properties
  if(!['motorway','primary','secondary','tertiary','trunk','minor','residential'].includes(p.class)||p.brunnel||p.access==='private')continue
  const g=f.geometry
  for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){
   let length=0,near=Infinity
   const nodes=[]
   for(const coord of line){
    const [x,z]=local(maplibregl.MercatorCoordinate.fromLngLat(coord))
    const last=nodes.at(-1)
    if(last)length+=Math.hypot(x-last.x,z-last.z)
    if(!last||length>last.length)nodes.push({x,z,length})
    near=Math.min(near,Math.hypot(x,z))
   }
   if(length<38||near>310)continue
   const id=[line[0].join(),line.at(-1).join()].sort().join('/')
   if(seen.has(id))continue
   seen.add(id)
   lanes.push({nodes,length,near,offset:p.oneway?0:1.45})
  }
 }
 const cars=[]
 for(const lane of lanes.sort((a,b)=>a.near-b.near).slice(0,28)){
  const n=Math.min(6,Math.ceil(lane.length/85))
  for(let i=0;i<n;i++)cars.push({...lane,d:lane.length*(i+.37)/n,speed:6+lane.length%4,segment:1})
 }
 if(!cars.length)return
 const parts=[
  [0,.64,0,1.9,.78,4.5,null],[0,1.21,-.2,1.68,.58,2.66,0x223849],
  [0,1.54,-.2,1.58,.13,2.2,null],[0,.74,2.27,1.65,.17,.06,0xfff3b0],
  [0,.72,-2.27,1.66,.18,.06,0xd52329],
  ...[-1,1].flatMap(s=>[-1,1].map(t=>[s*.92,.35,t*1.38,.24,.61,.7,0x172530]))
 ]
 const fleet=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),cars.length*parts.length)
 fleet.frustumCulled=false
 const colors=[0xf4f6fb,0x39658a,0xeead40,0x994748,0x324153]
 const m=new T.Matrix4(),scale=new T.Vector3()
 cars.forEach((_,i)=>parts.forEach((part,j)=>fleet.setColorAt(i*parts.length+j,new T.Color(part[6]??colors[i%5]))))
 group.add(fleet)
 let initialized=false
 group.userData.drive=dt=>{
  if(initialized&&dt===0)return cars[0].d
  cars.forEach((car,i)=>{
   const next=(car.d+dt*car.speed)%car.length
   if(next<car.d)car.segment=1
   car.d=next
   while(car.nodes[car.segment].length<=car.d)car.segment++
   const k=car.segment
   const a=car.nodes[k-1],b=car.nodes[k],len=b.length-a.length
   const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len
   const angle=Math.atan2(dx,dz),fade=Math.min(1,car.d/5,(car.length-car.d)/5)
   parts.forEach(([u,y,v,w,h,d],j)=>{
    const side=u-car.offset,forward=car.d-a.length+v
    m.makeRotationY(angle).scale(scale.set(w,h,d).multiplyScalar(fade))
    m.setPosition(a.x+dx*forward+dz*side,y,a.z+dz*forward-dx*side)
    fleet.setMatrixAt(i*parts.length+j,m)
   })
  })
  fleet.instanceMatrix.needsUpdate=true
  initialized=true
  return cars[0].d
 }
}
