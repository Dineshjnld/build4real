// Loaded only when the city picker requests a globe. The list and the sphere
// use the same filtered city objects and published centre coordinates.
import * as T from './three.module.min.js'

const radians=Math.PI/180
function point([lon,lat]){
 const a=lon*radians,b=lat*radians
 return new T.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
}

// The local map is a blue-tinted composite. Grade its encoded RGB values
// directly so city lights stay visible in shadow, even on the night side.
function earthMaterial(texture){
 return new T.ShaderMaterial({
  uniforms:{chart:{value:texture}},
  vertexShader:`
   varying vec2 mapUV;
   varying vec3 viewNormal;
   void main(){
    mapUV=uv;
    viewNormal=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
  `,
  fragmentShader:`
   varying vec2 mapUV;
   varying vec3 viewNormal;
   uniform sampler2D chart;
   void main(){
    vec3 n=normalize(viewNormal);
    vec3 map=texture2D(chart,mapUV,-.45).rgb;
    float sun=dot(n,normalize(vec3(-.70,.80,.04)));
    float light=smoothstep(-.26,.84,sun);
    float lights=smoothstep(.17,.53,map.r-.35*map.b);
    vec3 sea=vec3(.016,.055,.13);
    vec3 terrain=mix(vec3(.054,.177,.262),vec3(.62,.83,.75),light);
    vec3 color=sea+terrain*map*map;
    color+=vec3(.124,.129,.124)*map*light;
    color=mix(color,vec3(1.,.65,.24)+vec3(0.,.22,.34)*lights,lights*(1.-.56*light));

    // Longer viewing paths near the limb scatter more light.
    float rim=1.-clamp(n.z,0.,1.);
    float scatter=.26+.74*smoothstep(-.66,.8,sun);
    color+=scatter*(vec3(.05,.38,.75)*pow(rim,2.8)+vec3(.52,.88,1.)*pow(rim,12.));
    gl_FragColor=vec4(color,1.);
   }
  `
 })
}

export function mountGlobe(stage,{select,step,open,unavailable}){
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(!gl)throw Error('3D unavailable')
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 const scene=new T.Scene(),world=new T.Group()
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
 camera.position.z=4
 const texture=new T.TextureLoader().load(new URL('cities/earth.webp',import.meta.url).href,()=>{
  if(dead)return
  render();stage.removeAttribute('aria-busy')
 },undefined,()=>{if(!dead)unavailable()})
 texture.wrapS=T.RepeatWrapping
 const surface=new T.Mesh(new T.SphereGeometry(1,128,80),earthMaterial(texture))
 surface.rotation.y=-Math.PI/2
 scene.add(world)
 const dot=document.createElement('canvas');dot.width=dot.height=32
 const context=dot.getContext('2d')
 context.fillStyle='#73f2cd';context.strokeStyle='#041832';context.lineWidth=4
 context.arc(16,16,13,0,2*Math.PI);context.fill();context.stroke()
 const sprite=new T.CanvasTexture(dot);sprite.colorSpace=T.SRGBColorSpace
 const pins=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({map:sprite,transparent:true,size:7,sizeAttenuation:false}))
 world.add(surface,pins)
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const zoomIn=stage.querySelector('#globe-in'),zoomOut=stage.querySelector('#globe-out')
 const center=document.createElement('button')
 center.type='button';center.className='globe-center'
 center.setAttribute('aria-label','Recenter globe and reset zoom')
 center.title='Recenter globe and reset zoom (Home)'
 zoomOut.after(center)
 // Use the same orthographic projection for hit testing and the selected
 // city. The label never rotates into a mirror image on the far side.
 const label=document.createElement('span'),name=document.createElement('span')
 label.className='globe-label';label.setAttribute('aria-hidden','true')
 label.append(name)
 label.hidden=true;stage.append(label)
 let frame,resizeFrame,drag,visible=[],current,dead=false,radius,zoom=1
 let width,height
 function render(){
  if(dead||!radius||!texture.image)return
  renderer.render(scene,camera)
  for(const pin of visible)pin.screen.copy(pin.location).applyQuaternion(world.quaternion)
  const pos=current?.screen
  label.hidden=!pos||pos.z<=0||Math.abs(pos.x)*radius>width/2-8||Math.abs(pos.y)*radius>height/2-8
  if(!label.hidden){
   label.style.transform='translate('+pos.x*radius+'px,'+(-pos.y*radius)+'px)'
  }
 }
 function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h||dead)return
  radius=Math.min(w,h)*.437*zoom
  stage.style.setProperty('--radius',radius+'px')
  pins.material.size=6+Math.log2(zoom)
  zoomIn.disabled=zoom===8;zoomOut.disabled=zoom===1
  if(w!==width||h!==height){
   renderer.setSize(w,h,false)
   width=w;height=h
  }
  Object.assign(camera,{left:-w/(2*radius),right:w/(2*radius),top:h/(2*radius),bottom:-h/(2*radius)})
  camera.updateProjectionMatrix();render()
 }
 zoomIn.onclick=()=>{zoom=Math.min(8,zoom*2);resize()}
 zoomOut.onclick=()=>{zoom=Math.max(1,zoom/2);resize()}
 const size=new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize)})
 function focus(city){
  cancelAnimationFrame(frame)
  const previous=current
  current=visible.find(pin=>pin.hub===city)
  name.textContent=city?.name||''
  if(!current){render();return}
  const {x,y}=world.rotation
  const dx=city.point[1]*radians-x,dy=-city.point[0]*radians-y
  const turn=Math.atan2(Math.sin(dy),Math.cos(dy))
  const start=performance.now()
  const move=now=>{
   const t=reduced.matches||!previous||Math.abs(dx)+Math.abs(turn)<1e-5?1:Math.min(1,(now-start)/420)
   const u=1-(1-t)**3
   world.rotation.set(x+dx*u,y+turn*u,0)
   render()
   if(t<1)frame=requestAnimationFrame(move)
  }
  move(start)
 }
 center.onclick=()=>{
  zoom=1
  if(!current)world.rotation.set(0,0,0)
  resize();focus(current?.hub)
 }
 function update(cities,city){
  visible=cities.map(hub=>({hub,location:point(hub.point).multiplyScalar(1.001),screen:new T.Vector3()}))
  pins.geometry.dispose()
  pins.geometry=new T.BufferGeometry().setFromPoints(visible.map(p=>p.location))
  pins.visible=!!visible.length
  focus(city)
 }
 function nearestPin(event){
  const box=canvas.getBoundingClientRect()
  const x=event.clientX-box.left-box.width/2,y=event.clientY-box.top-box.height/2
  let nearest,distance=event.pointerType==='touch'?18:11
  for(const {hub,screen:pos} of visible){
   if(pos.z<=0)continue
   const d=Math.hypot(pos.x*radius-x,pos.y*radius+y)
   if(d<distance){distance=d;nearest=hub}
  }
  return nearest
 }
 canvas.tabIndex=0
 canvas.setAttribute('aria-label','City globe. Left and right arrows preview cities. Enter opens results. Plus and minus zoom. Home resets the view.')
 canvas.setAttribute('aria-describedby','globe-help')
 canvas.onkeydown=event=>{
  if(event.ctrlKey||event.metaKey||event.altKey)return
  switch(event.key){
   case 'Enter': if(current)open();break
   case '+':case '=':zoomIn.click();break
   case '-':zoomOut.click();break
   case 'Home':center.click();break
   case 'ArrowRight':step(1);break
   case 'ArrowLeft':step(-1);break
   default:return
  }
  event.preventDefault()
 }
 canvas.onpointerdown=event=>{
  if(!event.isPrimary||event.button!==0)return
  cancelAnimationFrame(frame)
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,lat:world.rotation.x,lon:world.rotation.y}
  canvas.setPointerCapture(event.pointerId)
 }
 canvas.onpointermove=event=>{
  if(!drag&&event.pointerType==='mouse'){
   const hover=nearestPin(event)
   canvas.style.cursor=hover?'pointer':''
   canvas.title=hover?.name||''
  }
  if(drag?.id!==event.pointerId)return
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y
  if(Math.hypot(dx,dy)<4&&!drag.moved)return
  if(!drag.moved){canvas.style.cursor='';canvas.title=''}
  drag.moved=true
  world.rotation.set(T.MathUtils.clamp(drag.lat+dy/radius,-Math.PI/2,Math.PI/2),drag.lon+dx/radius,0)
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(render)
 }
 canvas.onpointerup=event=>{
  if(drag?.id!==event.pointerId)return
  const hit=!drag.moved&&nearestPin(event)
  drag=null
  if(hit)select(hit)
 }
 canvas.onlostpointercapture=canvas.onpointercancel=event=>{if(drag?.id===event.pointerId)drag=null}
 canvas.addEventListener('webglcontextlost',()=>{if(!dead)unavailable()})
 stage.prepend(canvas);size.observe(stage);resize()
 return {focus,update,dispose(){
  dead=true;size.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(resizeFrame)
  for(const item of [pins,surface]){item.geometry.dispose();item.material.dispose()}
  center.remove();label.remove();stage.style.removeProperty('--radius')
  zoomIn.onclick=zoomOut.onclick=null
  sprite.dispose();texture.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove()
 }}
}
