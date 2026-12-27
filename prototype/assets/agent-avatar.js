// Render the portrait only when its panel is visible. The illustration is
// usable on its own while Three loads or if a WebGL context is unavailable.
export function mountAgentAvatar(container,{name='',active=false}={}){
 const shell=document.createElement('div')
 shell.className='b4r-avatar'
 const portrait=document.createElement('img')
 portrait.src=new URL('./agent-portrait.svg',import.meta.url).href
 portrait.alt=name?name+'’s agent':'Personal agent'
 portrait.draggable=false
 shell.append(portrait)
 container.append(shell)

 let visible=false,started=false,disposed=false,model
 const refresh=()=>model?.show(visible&&!document.hidden)
 const observer=new IntersectionObserver(async entries=>{
  visible=entries[entries.length-1].isIntersecting
  refresh()
  if(!visible||started||disposed)return
  started=true
  try{
   const T=await import('./three.module.min.js')
   if(disposed)return
   let seed=0
   for(const char of String(name))seed=(seed*31+char.codePointAt(0))>>>0
   model=createAvatar(T,shell,portrait,seed,active,()=>{
    portrait.hidden=false
    model?.dispose();model=null
   })
   refresh()
  }catch{
   model?.dispose();model=null
   portrait.hidden=false
  }
 })
 observer.observe(shell)
 document.addEventListener('visibilitychange',refresh)
 return ()=>{
  disposed=true
  observer.disconnect()
  document.removeEventListener('visibilitychange',refresh)
  model?.dispose();model=null
  shell.remove()
 }
}

// The display is part of the curved face, so highlights follow its surface
// and the eyes disappear naturally as the helmet turns away from the camera.
export function visor(T,active){
 return new T.ShaderMaterial({
  uniforms:{blink:{value:1},gaze:{value:new T.Vector2()},awake:{value:active?1:0},talk:{value:0},listen:{value:0},cheer:{value:0}},
  vertexShader:`
   varying vec3 pos;
   varying vec3 norm;
   void main(){
    pos=position;
    norm=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
  `,
  fragmentShader:`
   varying vec3 pos;
   varying vec3 norm;
   uniform float blink,awake,talk,listen,cheer;
   uniform vec2 gaze;
   void main(){
    vec3 n=normalize(norm);
    vec3 glass=mix(vec3(.023,.042,.115),vec3(.095,.155,.275),smoothstep(.10,.96,n.y));
    glass+=vec3(.20,.40,.75)*pow(1.-max(n.z,0.),2.5);
    float shine=max(dot(n,normalize(vec3(-.75,.78,.65))),0.);
    glass+=vec3(.39,.50,.66)*pow(shine,14.);
    vec2 p=pos.xy;
    float open=.32+.68*blink;
    vec2 e=vec2(abs(p.x-gaze.x)-.36,p.y-.065-gaze.y+.014*listen);
    e.y-=clamp(e.y,-.135*open,.135*open);
    float eye=length(e*vec2(1.59,1.))-.116*open*(1.+.10*listen)*(1.-.28*cheer);
    vec3 light=mix(vec3(.28,.83,1.),vec3(.25,1.,.85),awake);
    glass+=light*.42*exp(-12.*max(eye,0.));
    glass=mix(glass,light+vec3(.20,.09,.01)*smoothstep(-.1,.12,e.y),1.-smoothstep(-.017,.012,eye));
    float reach=.113+.028*cheer;
    float sx=clamp(p.x,-reach,reach);
    float smile=length(vec2((p.x-sx)*1.59,p.y+.307+.018*cheer-(4.6-1.15*cheer)*sx*sx));
    float smileLine=.27*exp(-17.*smile)+.85*(1.-smoothstep(.019,.047,smile));
    // Speaking swaps the smile for an LED mouth that opens with the talk uniform.
    float speech=smoothstep(.06,.30,talk);
    vec2 mq=vec2(p.x/(.092+.012*talk),(p.y+.322)/(.017+.062*talk));
    float mouth=length(mq)-1.;
    float mouthLine=(1.-smoothstep(-.08,.16,mouth))+.22*exp(-2.8*max(mouth,0.));
    glass+=light*((1.-speech)*smileLine+speech*mouthLine);
    float cheek=length((vec2(abs(p.x),p.y)-vec2(.57,-.24))*vec2(.79,1.6));
    glass+=vec3(.98,.35,.16)*((.19+.15*cheer)*exp(-14.*cheek)+.85*(1.-smoothstep(.04,.063,cheek)));
    // Shade the bezel on the lens itself. Intersecting thin shells would
    // shimmer around the rim when the user rotates the portrait.
    vec3 rim=mix(vec3(.24,.31,.47),vec3(.77,.83,.97),smoothstep(-.7,.85,n.y-.4*n.x));
    vec3 edge=mix(rim,vec3(.058,.085,.16),smoothstep(.457,.509,pos.z));
    gl_FragColor=vec4(mix(edge,glass,smoothstep(.575,.612,pos.z)),1.);
   }
  `
 })
}

// Project a smooth sphere onto a superellipsoid. A power above two makes
// broader faces and rounded edges without seams or bevel textures.
export function shellGeometry(T,power,columns=48,rows=32){
 const geometry=new T.SphereGeometry(1,columns,rows)
 const {position,normal}=geometry.attributes
 const p=new T.Vector3()
 const slope=n=>Math.sign(n)*Math.abs(n)**(power-1)
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i)
  const radius=(Math.abs(p.x)**power+Math.abs(p.y)**power+Math.abs(p.z)**power)**(-1/power)
  position.setXYZ(i,p.x*radius,p.y*radius,p.z*radius)
  p.set(slope(p.x),slope(p.y),slope(p.z)).normalize()
  normal.setXYZ(i,p.x,p.y,p.z)
 }
 return geometry
}

function buildRobot(T,scene,seed,active){
 const plastic=(color,shine=40,specular=0x383844)=>new T.MeshPhongMaterial({color,shininess:shine,specular})
 const pearl=plastic(0xf0f3ff),silver=plastic(0x9eaac5),ink=plastic(0x1a233d,65)
 const blue=plastic([0x3257ec,0x5145e5,0x2855d4,0x2164dd][seed%4],55)
 const orange=plastic([0xff6829,0xff8035,0xff673c][seed%3],70)
 const glow=new T.MeshBasicMaterial({color:active?0x70ffd3:0x8de7ff})
 const porcelain=new T.MeshBasicMaterial({color:0xffffff})
 const round=new T.SphereGeometry(1,24,16),box=shellGeometry(T,3.05)
 const tube=new T.CylinderGeometry(1,1,1,32)
 function mesh(group,geometry,material,x,y,z,w,h,d){
  const item=new T.Mesh(geometry,material)
  item.position.set(x,y,z)
  item.scale.set(w,h,d)
  group.add(item)
  return item
 }
 function group(parent,x=0,y=0,z=0){
  const item=new T.Group()
  item.position.set(x,y,z)
  parent.add(item)
  return item
 }

 const bot=group(scene),head=group(bot,0,.47)
 mesh(head,box,pearl,0,0,0,1.055,.755,.704)
 const glass=visor(T,active)
 mesh(head,box,glass,0,-.035,.405,.938,.61,.414)
 // Earpieces are built outwards along the same axis on each side.
 const arms=[]
 for(const side of [-1,1]){
  const pod=group(head,side*.992,-.048)
  pod.rotation.z=-side*Math.PI/2
  mesh(pod,tube,ink,0,.015,0,.368,.126,.368)
  mesh(pod,round,blue,0,.113,0,.341,.147,.341)
  mesh(pod,tube,pearl,0,.221,0,.224,.052,.224)
  mesh(pod,round,orange,0,.255,0,.149,.045,.149)

  const arm=group(bot,side*.64,-.57)
  arms.push(arm)
  mesh(arm,round,ink,0,0,0,.157,.151,.153)
  mesh(arm,round,pearl,0,-.188,0,.179,.331,.203)
  mesh(arm,tube,blue,0,-.362,0,.156,.078,.179)
  mesh(arm,round,ink,0,-.48,0,.11,.108,.128)
 }
 const aerial=group(head,.5,.61,-.09)
 aerial.rotation.z=-.35
 mesh(aerial,tube,ink,0,.171,0,.031,.342,.031)
 mesh(aerial,tube,blue,0,.102,0,.078,.1,.078)
 mesh(aerial,round,orange,0,.358,0,.112,.112,.112)

 mesh(bot,tube,ink,0,-.32,0,.364,.282,.364)
 mesh(bot,tube,blue,0,-.383,0,.381,.079,.381)
 mesh(bot,box,pearl,0,-.788,0,.555,.414,.458)
 mesh(bot,box,blue,0,-.8,.406,.29,.164,.093)
 const bars=[-1,0,1].map(i=>mesh(bot,box,porcelain,.101*i,-.8,.504,.026,i ? .053 : .101,.017))
 mesh(bot,tube,ink,0,-1.181,0,.289,.083,.289)
 mesh(bot,tube,glow,0,-1.222,0,.219,.023,.219)

 // A slim orbital track behind the robot and a low ceramic charging pad.
 const track=new T.TorusGeometry(1,.006,6,96)
 const orbit=group(scene,0,.025,-.86)
 orbit.rotation.z=.285
 const wire=new T.MeshBasicMaterial({color:0x8099ed,transparent:true,opacity:.54})
 mesh(orbit,track,wire,0,0,0,1.58,.93,1)
 mesh(orbit,round,orange,-1.58,0,0,.066,.066,.066)
 mesh(orbit,round,blue,1.58,0,0,.089,.089,.089)
 mesh(orbit,round,blue,-1.38,.451,0,.033,.033,.033)
 mesh(orbit,round,orange,1.295,-.531,0,.043,.043,.043)
 const pad=group(scene,0,-1.465)
 mesh(pad,tube,blue,0,-.055,0,.86,.062,.86)
 mesh(pad,tube,silver,0,-.016,0,.928,.074,.928)
 mesh(pad,tube,pearl,0,.028,0,.923,.024,.923)
 mesh(pad,track,blue,0,.044,0,.795,.795,.795).rotation.x=Math.PI/2
 mesh(pad,tube,silver,0,.042,0,.64,.009,.64)
 mesh(pad,tube,ink,0,.049,0,.566,.009,.566)
 mesh(pad,track,glow,0,.056,0,.464,.464,.464).rotation.x=Math.PI/2

 const initial=(seed%2===0?1:-1)*(.18+(seed%7)*.015)
 return (time,angle,gaze)=>{
  const sway=Math.sin(time*1.6)
  bot.position.y=.029*sway
  bot.rotation.y=initial+angle
  head.rotation.set(.024*sway,.046*sway,.025*Math.sin(time*.83))
  arms[0].rotation.z=-.30-.05*sway
  arms[1].rotation.z=.30+.05*sway
  glass.uniforms.gaze.value.set(gaze.x,gaze.y)
  const phase=time%4.6
  glass.uniforms.blink.value=Math.min(1,Math.abs(phase-3.2)*9)
  if(active)bars.forEach((bar,i)=>{bar.scale.y=.075+Math.sin(time*4+i*1.9)*.028})
 }
}

function createAvatar(T,host,portrait,seed,active,onLost){
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
 if(!gl)throw Error('WebGL unavailable')
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,20)
 camera.position.set(0,1.28,9)
 camera.lookAt(0,0,0)
 scene.add(new T.HemisphereLight(0xffffff,0xb8c6f4,1.58))
 function light(color,intensity,x,y,z){
  const lamp=new T.DirectionalLight(color,intensity)
  lamp.position.set(x,y,z)
  scene.add(lamp)
 }
 light(0xfff4e6,2.41,-4,6,5)
 light(0x859aff,1.45,4,1,-2)
 const pose=buildRobot(T,scene,seed,active)
 const motion=matchMedia('(prefers-reduced-motion:reduce)')
 const pause=document.createElement('button')
 pause.type='button'
 pause.className='b4r-avatar-pause'
 const events=new AbortController(),listen=(node,event,fn)=>node.addEventListener(event,fn,{signal:events.signal})
 const gaze={x:0,y:0}
 let shown=false,dead=false,paused=false,drag,angle=0,frame=0,last=0,elapsed=0
 const draw=()=>{
  if(!shown||dead||!canvas.width)return
  pose(motion.matches||paused?0:elapsed,angle,gaze)
  renderer.render(scene,camera)
  portrait.hidden=true
 }
 function tick(now){
  if(now-last>=1000/24){
   if(last)elapsed+=Math.min(.1,(now-last)/1000)
   last=now;draw()
  }
  frame=requestAnimationFrame(tick)
 }
 function refresh(){
  cancelAnimationFrame(frame)
  last=0
  pause.hidden=motion.matches
  pause.setAttribute('aria-label',paused?'Resume agent motion':'Pause agent motion')
  pause.title=pause.getAttribute('aria-label')
  pause.dataset.paused=String(paused)
  draw()
  if(shown&&!dead&&!paused&&!motion.matches)frame=requestAnimationFrame(tick)
 }
 function resize(){
  const width=host.clientWidth,height=host.clientHeight
  if(dead||!width||!height)return
  const unit=Math.min(width/3.52,height/3.6)
  renderer.setSize(width,height,false)
  Object.assign(camera,{left:-width/(2*unit),right:width/(2*unit),top:height/(2*unit),bottom:-height/(2*unit)})
  camera.updateProjectionMatrix()
  draw()
 }
 function turn(degrees){
  const value=((degrees%360)+360)%360
  angle=value*Math.PI/180
  canvas.setAttribute('aria-valuenow',String(Math.round(value)%360))
  canvas.setAttribute('aria-valuetext',Math.round(value)%360+' degrees')
  draw()
 }
 canvas.tabIndex=0
 canvas.setAttribute('role','slider')
 canvas.setAttribute('aria-label','Rotate '+portrait.alt)
 canvas.setAttribute('aria-valuemin','0')
 canvas.setAttribute('aria-valuemax','359')
 canvas.setAttribute('aria-description','Drag horizontally or use the arrow keys. Home resets the view.')
 canvas.title='Drag to rotate · Home to reset'
 listen(canvas,'keydown',event=>{
  if(event.ctrlKey||event.altKey||event.metaKey)return
  const step=event.shiftKey?45:15
  const degrees=Math.round(angle*180/Math.PI)
  switch(event.key){
   case 'ArrowLeft':case 'ArrowDown':turn(degrees-step);break
   case 'ArrowRight':case 'ArrowUp':turn(degrees+step);break
   case 'Home':turn(0);break
   case 'End':turn(359);break
   default:return
  }
  event.preventDefault()
 })
 listen(canvas,'pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return
  drag={id:event.pointerId,x:event.clientX,start:angle*180/Math.PI}
  gaze.x=gaze.y=0
  canvas.setPointerCapture(event.pointerId)
 })
 listen(canvas,'pointermove',event=>{
  if(drag?.id===event.pointerId){
   turn(drag.start+(event.clientX-drag.x)*240/Math.min(canvas.clientWidth,canvas.clientHeight))
  }else if(!drag&&!motion.matches&&!paused&&event.pointerType==='mouse'){
   gaze.x=.16*(event.offsetX/canvas.clientWidth-.5)
   gaze.y=.13*(.5-event.offsetY/canvas.clientHeight)
  }
 })
 listen(canvas,'pointerleave',()=>{gaze.x=gaze.y=0})
 listen(canvas,'lostpointercapture',()=>{drag=null})
 listen(canvas,'webglcontextlost',onLost)
 listen(pause,'click',()=>{paused=!paused;refresh()})
 listen(motion,'change',()=>{gaze.x=gaze.y=0;refresh()})
 const box=new ResizeObserver(resize)
 host.append(canvas,pause)
 box.observe(host)
 resize();turn(0)
 return {
  show(value){shown=value;refresh()},
  dispose(){
   if(dead)return
   dead=true
   cancelAnimationFrame(frame)
   events.abort();box.disconnect()
   const resources=new Set()
   scene.traverse(node=>{
    if(node.isMesh){resources.add(node.geometry);resources.add(node.material)}
   })
   resources.forEach(item=>item.dispose())
   renderer.dispose()
   if(!gl.isContextLost())renderer.forceContextLoss()
   canvas.remove();pause.remove()
  }
 }
}
