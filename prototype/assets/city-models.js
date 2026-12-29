import {detailStreet} from './hyd-street.js'
import {facades} from './hyd-facades.js'
import * as T from './three.module.min.js'

// Local axes are east, up and south. Keep the origin close to the walkers
// so Mercator coordinates retain precision when transferred to the GPU.
export function createWalkers(map,layer,colors){
 const scene=new T.Scene(),camera=new T.Camera()
 const transform=new T.Matrix4()
 let renderer,visible=false,failed=false
 const sun=new T.DirectionalLight(0xfff5df,2.4)
 sun.position.set(-4,8,5)
 scene.add(sun,new T.HemisphereLight(0xffffff,0xaac5df,1.75))
 const ball=new T.SphereGeometry(1,20,14)
 const paint=color=>new T.MeshStandardMaterial({color,roughness:.38,metalness:.16})
 const dark=paint(0x142539),white=paint(0xeaf4ff)
 function joint(parent,x,y,z){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z)
  return g
 }
 function part(parent,m,x,y,z,w,h,d){
  const mesh=new T.Mesh(ball,m)
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d)
  parent.add(mesh)
  return mesh
 }
 const labels=layer.querySelectorAll(".city-bot")
 const crowns=[]
 // A shared capsule mesh gives the limbs rounded joints without seams.
 const capsule=new T.CapsuleGeometry(1,2,5,12)
 function segment(parent,material,x,y,z,w,h,d){
  const mesh=part(parent,material,x,y,z,w,h/2,d)
  mesh.geometry=capsule
  return mesh
 }
 const walkers=colors.map((color,index)=>{
  const shell=paint(color),base=joint(scene,0,0,0)
  const skin=paint([0xb87652,0x8a5136,0xdca37d][index])
  const hair=paint([0x241d24,0x332223,0x472d21][index])
  const pants=paint([0x193349,0x463950,0x203c3a][index])
  const shade=new T.MeshBasicMaterial({color:0x122334,transparent:true,opacity:.29,depthWrite:false})
  part(base,shade,1,.15,1,11,.13,8)
  part(base,shade,6,.12,-5,12,.1,6).rotation.y=.65
  const body=joint(base,0,30,0)
  const chest=joint(body,0,0,0),head=joint(chest,0,25,1)
  part(body,pants,0,.3,0,6.3,4,4.2)
  segment(chest,shell,0,10,0,7,11,4.8)
  part(chest,shell,0,15,0,9,5,5)
  part(chest,skin,0,20,0,2.5,4,2.5)
  segment(chest,pants,0,10,-5,6,9,3.8)
  segment(chest,shell,0,9,-8,3.8,3,.8)
  part(head,skin,0,0,0,4.6,5.8,4.7)
  part(head,hair,0,2,-1,5,5,4.8)
  part(head,skin,0,-1,4.4,.8,1.2,.9)
  if(index===1)part(head,hair,0,1,-5,3.7,4,3.7)
  if(index===0){
   part(head,shell,0,4,0,5.3,3.3,5.4)
   part(head,shell,0,3,4,5,.55,4)
  }
  crowns.push(joint(head,0,8,0))
  const limbs=[-1,1].map(side=>{
   part(head,dark,side*1.9,.3,4.25,.46,.55,.35)
   part(head,skin,side*4.4,0,0,.8,1.4,1)
   segment(chest,pants,side*4.6,13,3,1,6,1)
   const hip=joint(body,side*3.2,0,0),knee=joint(hip,0,-14,0)
   segment(hip,pants,0,-6.6,0,3.2,9,3.5)
   segment(knee,pants,0,-6,0,2.5,8,2.7)
   const foot=joint(knee,0,-13,0)
   part(foot,white,0,-1,2,2.8,1.9,5)
   part(foot,dark,0,-2.35,2,2.8,.56,5)
   const arm=joint(chest,side*8,15,0),elbow=joint(arm,0,-11,0)
   segment(arm,shell,0,-4,0,2.7,7.2,2.8)
   segment(elbow,shell,0,-4,0,2.2,6,2.3)
   part(elbow,skin,0,-10,0,1.9,3,2.1)
   return {hip,knee,foot,arm,elbow,side}
  })
  let px,py,phase=index*2,yaw=0,stride=0,stamp=0
  return ([x,y,z],center,mix,moving,size)=>{
   const dx=x-(px??x),dy=y-(py??y),distance=Math.hypot(dx,dy)
   px=x;py=y
   const now=performance.now(),dt=Math.min(.15,(now-stamp)/1000)
   stamp=now
   const walking=moving&&distance>0&&distance<30*size
   stride=moving?T.MathUtils.damp(stride,walking?1-mix:0,12,dt):0
   if(walking)phase=(phase+distance*Math.PI/(21*size))%(2*Math.PI)
   const target=mix>.8?Math.atan2(center[0]-x,center[1]-y):walking?Math.atan2(dx,dy):yaw
   yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-10*dt))
   base.position.set(x,z,y)
   shade.opacity=z>0?0:.29
   base.scale.setScalar(size)
   body.rotation.y=yaw
   body.position.y=29.75-stride*(.25+2.15*Math.sin(phase)**2)
   body.position.x=.75*stride*Math.sin(phase)
   chest.rotation.x=.08*stride
   body.rotation.z=.035*Math.sin(phase)*stride
   chest.rotation.y=.14*Math.sin(phase)*stride
   head.rotation.y=-chest.rotation.y*.7
   for(const {hip,knee,foot,arm,elbow,side} of limbs){
    const swing=Math.sin(phase)*side*stride
    // Solve thigh and shin angles for a planted stance and lifted recovery.
    const lift=Math.max(0,Math.cos(phase)*side)*stride
    const forward=10.5*swing,down=body.position.y-2.95-4.6*lift
    const reach=Math.min(27,Math.hypot(forward,down))
    knee.rotation.x=Math.acos(T.MathUtils.clamp((reach*reach-365)/364,-1,1))
    hip.rotation.x=-Math.atan2(forward,down)-Math.atan2(13*Math.sin(knee.rotation.x),14+13*Math.cos(knee.rotation.x))
    foot.rotation.x=-hip.rotation.x-knee.rotation.x-.24*lift*swing
    arm.rotation.x=.44*swing
    arm.rotation.z=side*(.11+mix*.24)
    elbow.rotation.x=.32+.14*swing+mix*(side>0?1.2:.48)
   }
  }
 })

 const screen=new T.Vector3()
 const custom={
  id:'street-walkers',type:'custom',renderingMode:'3d',
  onAdd(_,gl){
   try{
    renderer=new T.WebGLRenderer({canvas:map.getCanvas(),context:gl})
    renderer.autoClear=false
   }catch{failed=true}
  },
  render(gl,args){
   if(!visible||failed||!renderer)return
   try{
    camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(transform)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    renderer.resetState()
    // The map owns both buffers. Keep building depth for occlusion.
    renderer.render(scene,camera)
    const height=map.getCanvas().clientHeight
    const placed=[]
    crowns.forEach((crown,i)=>{
     crown.getWorldPosition(screen).project(camera)
     const gap=Number(labels[i].dataset.ground)-(1-screen.y)*height/2
     const tag=labels[i].firstChild
     const x=(screen.x+1)*map.getCanvas().clientWidth/2
     let bottom=Math.max(24,Math.round(gap)+5)
     const ground=Number(labels[i].dataset.ground)
     const width=Math.min(180,tag.offsetWidth||84)
     for(const prev of placed.sort((a,b)=>b.y-a.y)){
      if(Math.abs(prev.x-x)<(width+prev.width)/2+6&&Math.abs(prev.y-(ground-bottom))<28)
       bottom=ground-prev.y+28
     }
     placed.push({x,y:ground-bottom,width})
     tag.style.bottom=bottom+'px'
    })
    layer.classList.add('models-ready')
   }catch(error){
    failed=true
    layer.classList.remove('models-ready')
    console.warn('Street walkers switched to fallback',error)
   }
  },
  onRemove(){
   renderer?.dispose()
   renderer=null
   visible=false
   layer.classList.remove('models-ready')
  }
 }
 let origin,units,blocks,street
 return (points,mix,moving,talking,office,path,dt)=>{
  if(!points){
   visible=false
   if(street){
    scene.remove(street)
    for(const mesh of street.children){mesh.dispose?.();mesh.geometry.dispose();mesh.material.dispose()}
    street=null
    delete layer.dataset.traffic
    delete layer.dataset.streetDetails
   }
   if(blocks){
    scene.remove(blocks);blocks.geometry.dispose();blocks.material.dispose()
    blocks=null
   }
   delete layer.dataset.facades
   origin=null
   map.triggerRepaint()
   return
  }
  if(failed)return
  if(!map.getLayer(custom.id))map.addLayer(custom)
  if(!origin){
   origin=points[1]
   units=origin.meterInMercatorCoordinateUnits()
   if(office){
    street=detailStreet(map,origin,units,path)
    scene.add(street)
    layer.dataset.streetDetails=String(street.children.reduce((sum,m)=>sum+(m.count||0),0))
    blocks=facades(map,origin,units)
    if(blocks){
     scene.add(blocks)
     layer.dataset.facades=String(blocks.userData.buildings)
    }
   }
   transform.makeTranslation(origin.x,origin.y,0)
    .scale(new T.Vector3(units,-units,units))
    .multiply(new T.Matrix4().makeRotationX(Math.PI/2))
  }
  if(street?.userData.drive)layer.dataset.traffic=street.userData.drive(moving?dt/1000:0).toFixed(2)
  const local=points.map(p=>[(p.x-origin.x)/units,(p.y-origin.y)/units,p.z/units])
  // Oversized map mascots stay readable at district zoom and get closer
  // to human scale on approach. Their feet remain at ground elevation.
  const size=(innerWidth<650?.78:1)*1.08*2**((16.35-map.getZoom())*.66)
  walkers.forEach((draw,i)=>{
   const paired=talking&&i!==1
   draw(local[i],paired?local[2-i]:local[1],paired?1:mix,moving,size)
  })
  visible=true
  map.triggerRepaint()
 }
}
