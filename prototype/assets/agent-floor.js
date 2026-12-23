// A fixed orthographic projection keeps the control labels and WebGL-free
// rendition aligned, even inside resizable split panes.
import {shellGeometry,visor} from './agent-avatar.js'

const W=11.66,H=8.45,pitch=.55,offset=.58
const stations={
 owner:    {x:-3.36,z:0,   radius:1.12,scale:.96,color:'#d5fb55',trim:'#a4cf24',yaw:.27},
 scout:    {x: .08,z:-4.07,radius:.91, scale:.70,color:'#ffa658',trim:'#ed682f',yaw:-.22,label:'Job scout'},
 referrer: {x:3.55,z:-.47, radius:.93, scale:.74,color:'#53d5b6',trim:'#099477',yaw:-.37,label:'Referrer'},
 reviewer: {x:.06,z:4.00,  radius:.94, scale:.73,color:'#83bafa',trim:'#3879db',yaw:.21,label:'Project lead'}
}
const ids=Object.keys(stations)
const pct=n=>n*100+'%'
const pos=(x,z)=>[pct(.5+x/W),pct(.5+(offset+z*Math.sin(pitch))/H)]

export function mountAgentFloor(host,{name='My agent',labels={},onSelect,selected='owner'}={}){
 const shell=document.createElement('div')
 shell.className='agent-floor'
 shell.setAttribute('role','group')
 shell.setAttribute('aria-label','Agent stations')
 const world=document.createElement('div')
 world.className='af-world'
 const still=document.createElement('img')
 still.src=new URL('./agent-floor.webp',import.meta.url).href
 still.className='af-still'
 still.alt=''
 still.draggable=false
 world.append(still)
 const nodes={}
 let visible=false,started=false,paused=false,dead=false,model,event={},ping
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const abort=new AbortController(),opts={signal:abort.signal}
 function select(id){
  if(!ids.includes(id)||dead)return
  selected=id
  for(const key of ids)nodes[key].setAttribute('aria-pressed',String(key===id))
  model?.draw()
 }
 for(const id of ids){
  const desk=stations[id]
  const node=document.createElement('button')
  node.className='af-label'
  node.type='button'
  node.dataset.agentId=id
  const label=document.createElement('span')
  label.textContent=labels[id]||desk.label||name||'My agent'
  node.setAttribute('aria-label',label.textContent+(id==='owner'?' · My agent':''))
  node.append(label)
  node.title=label.textContent
  const [left,top]=pos(desk.x,desk.z)
  Object.assign(node.style,{left,top})
  // Keep the broad robot hit target outside the label's text box. It
  // forwards to the same keyboard-accessible control as the visible name.
  const hit=document.createElement('span')
  hit.className='af-hit'
  hit.setAttribute('aria-hidden','true')
  Object.assign(hit.style,{left,top})
  hit.style.setProperty('--af-scale',desk.radius)
  hit.addEventListener('click',()=>node.click(),opts)
  node.style.setProperty('--af-id',desk.color)
  node.style.setProperty('--af-dial',desk.trim)
  node.addEventListener('click',()=>{select(id);onSelect?.(id)},opts)
  for(const target of [node,hit]){
   target.addEventListener('pointerenter',()=>model?.hover(id),opts)
   target.addEventListener('pointerleave',()=>model?.hover(null),opts)
  }
  world.append(hit,node)
  nodes[id]=node
 }
 shell.append(world)
 host.append(shell)
 function layout(){
  if(dead)return
  const unit=Math.min(shell.clientWidth/W,shell.clientHeight/H)
  if(!unit)return
  world.style.width=unit*W+'px'
  world.style.height=unit*H+'px'
  world.style.setProperty('--af-u',unit+'px')
  for(const id of ids)nodes[id].style.marginTop=stations[id].radius*.87*unit+'px'
  model?.size()
 }
 function refresh(){
  const active=visible&&!dead&&!document.hidden
  const animate=active&&!paused&&!reduced.matches
  shell.dataset.motion=animate?'on':'off'
  model?.show(active,animate)
 }
 function fallback(){
  still.hidden=false
  model?.dispose()
  model=null
  shell.dataset.mode='still'
 }
 const resize=new ResizeObserver(layout)
 resize.observe(shell)
 layout();select(selected)
 const watch=new IntersectionObserver(async entries=>{
  visible=entries.at(-1).isIntersecting
  refresh()
  if(!visible||started||dead)return
  started=true
  try{
   const T=await import('./three.module.min.js')
   if(dead)return
   model=createFloor(T,world,still,()=>({selected,event}),fallback)
   layout()
   refresh()
  }catch{fallback()}
 })
 watch.observe(shell)
 document.addEventListener('visibilitychange',refresh,opts)
 reduced.addEventListener('change',refresh,opts)
 return {
  select,
  update(next={}){
   if(dead)return
   event=next||{}
   shell.dataset.phase=event.phase||'idle'
   for(const id of ids){
    const node=nodes[id]
    node.dataset.flow=event.to===id?'to':event.from===id?'from':'idle'
   }
   ping?.remove()
   if(event.phase==='running'||event.phase==='completed'&&event.delivered){
    const a=stations[event.from],b=stations[event.to]
    if(a&&b&&a!==b){
     ping=document.createElement('i')
     ping.className='af-ping'
     ping.setAttribute('aria-hidden','true')
     for(const [key,t] of [['a',.265],['b',.735]]){
      const [x,y]=pos(a.x*(1-t)+b.x*t,a.z*(1-t)+b.z*t)
      ping.style.setProperty('--'+key+'x',x)
      ping.style.setProperty('--'+key+'y',y)
     }
     world.append(ping)
    }
   }
   model?.draw()
  },
  pause(value=true){paused=!!value;refresh()},
  dispose(){
   if(dead)return
   dead=true
   abort.abort();watch.disconnect();resize.disconnect()
   model?.dispose();model=null;shell.remove()
  }
 }
}

function createFloor(T,world,still,state,lost){
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'})
 if(!gl)throw Error('WebGL unavailable')
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 canvas.setAttribute('aria-hidden','true')
 canvas.className='af-canvas'
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,80)
 const c=Math.cos(pitch),s=Math.sin(pitch)
 camera.position.set(0,offset/c+25*s,25*c)
 camera.lookAt(0,offset/c,0)
 scene.add(new T.HemisphereLight(0xfffefa,0xc8c9d8,1.55))
 const lamp=(color,intensity,x,y,z)=>{
  const sun=new T.DirectionalLight(color,intensity)
  sun.position.set(x,y,z)
  scene.add(sun)
 }
 lamp(0xfff5ef,2.06,-5,8,3)
 lamp(0xdcf4ff,1.35,4,2,-4)
 const sphere=new T.SphereGeometry(1,20,14),tube=new T.CylinderGeometry(1,1,1,32)
 const rounded=shellGeometry(T,3.12),cap=shellGeometry(T,5.7)
 const mats=new Map()
 function enamel(color,shine=42){
  if(!mats.has(color))mats.set(color,new T.MeshPhongMaterial({color,shininess:shine,specular:0x27272d}))
  return mats.get(color)
 }
 const ivory=enamel(0xf8f8ee),white=enamel(0xffffff),gray=enamel(0xbfc3b7)
 const ink=enamel(0x20242a),metal=enamel(0x373f43),dark=enamel(0x11151b)
 const path=enamel(0xa1a79f)
 const glow=color=>new T.MeshBasicMaterial({color})
 const paleLight=glow(0xf8ffd9),bright=glow(0xd5fb55)
 function group(parent,x=0,y=0,z=0){
  const obj=new T.Group()
  parent.add(obj);obj.position.set(x,y,z)
  return obj
 }
 function part(parent,g,m,x,y,z,w,h,d){
  const mesh=new T.Mesh(g,m)
  parent.add(mesh)
  mesh.position.set(x,y,z)
  mesh.scale.set(w,h,d)
  return mesh
 }
 const egg=(p,m,x,y,z,w,h,d)=>part(p,sphere,m,x,y,z,w,h,d)
 const pill=(p,m,x,y,z,w,h,d)=>part(p,cap,m,x,y,z,w,h,d)
 const disc=(p,m,x,y,z,r,h)=>part(p,tube,m,x,y,z,r,h,r)
 function cable(p,points,width,mat){
  const curve=new T.CatmullRomCurve3(points.map(x=>new T.Vector3(...x)))
  const geometry=new T.TubeGeometry(curve,36,width,10,false)
  part(p,geometry,mat,0,0,0,1,1,1)
  return curve
 }
 // Analytic contact shadows stay soft in all resolutions without a shadow map.
 const plane=new T.PlaneGeometry(2,2)
 function shade(p,x,y,z,w,d,opacity,squareMix=0){
  const mat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{amount:{value:opacity},squareMix:{value:squareMix}},
   vertexShader:'varying vec2 v; void main(){v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;uniform float amount,squareMix;void main(){vec2 q=abs(v);float r=mix(length(q),pow(pow(q.x,4.)+pow(q.y,4.),.25),squareMix);gl_FragColor=vec4(.13,.16,.18,(1.-smoothstep(.12,1.,r))*amount);}'
  })
  part(p,plane,mat,x,y,z,w,d,1).rotation.x=-Math.PI/2
 }
 const poses={}
 function desk(id){
  const spec=stations[id],accent=enamel(spec.color),trim=enamel(spec.trim)
  const station=group(scene,spec.x,0,spec.z)
  const base=group(station)
  base.rotation.y=-Math.PI/4
  base.scale.set(spec.radius,1,spec.radius)
  shade(base,.24,.001,.38,1.64,1.76,.21,1)
  shade(base,.02,.002,.1,1.44,1.48,.45,1)
  pill(base,gray,0,.13,0,1.22,.119,1.22)
  pill(base,metal,0,.194,0,1.23,.085,1.23)
  pill(base,ivory,0,.307,0,1.255,.128,1.255)
  for(const i of [-1,1]){
   const led=group(base,0,.195,0)
   if(i<0)led.rotation.y=Math.PI/2
   pill(led,trim,0,0,1.232,.29,.028,.014)
   for(const x of [-1,0,1])pill(led,paleLight,x*.108,.007,1.25,.035,.012,.009)
  }
  disc(base,gray,0,.438,0,1.04,.018)
  disc(base,white,0,.446,0,1,.018)
  disc(base,enamel(0xe1e5db),0,.46,0,.88,.016)
  const rim=glow(spec.color)
  const halo=new T.TorusGeometry(.983,.024,8,64)
  part(base,halo,rim,0,.467,0,1,1,1).rotation.x=Math.PI/2
  shade(base,0,.476,0,.79,.77,.48)
  shade(base,.07,.475,-.24,1.06,.99,.18)
  shade(base,-.02,.478,.055,.514,.456,.33)
  const pivot=group(station,0,.51)
  pivot.scale.setScalar(spec.scale)
  const body=group(pivot)
  const large=id==='owner',scout=id==='scout',mail=id==='referrer',lead=id==='reviewer'
  const primary=large?ivory:accent
  const head=group(body,0,1.75)
  const lens=visor(T,large||mail)
  part(head,rounded,primary,0,0,0,1.068,.757,.724)
  part(head,rounded,lens,0,-.024,.435,.934,.606,.408)
  if(mail)head.scale.set(.98,.99,1)
  if(lead)head.scale.set(.95,.95,1)
  const arms=[]
  for(const side of [-1,1]){
   const pod=group(head,side*.985,-.04)
   pod.rotation.z=-side*Math.PI/2
   disc(pod,ink,0,.03,0,.38,.154)
   egg(pod,large?accent:ivory,0,.145,0,.35,.17,.35)
   disc(pod,trim,0,.278,0,.214,.06)
   disc(pod,large?ink:metal,0,.311,0,.137,.026)
   const shoulder=group(body,side*.63,.85)
   arms.push(shoulder)
   egg(shoulder,ink,0,0,0,.15,.166,.158)
   part(shoulder,rounded,large?accent:ivory,0,-.21,0,.166,.307,.21)
   disc(shoulder,metal,0,-.454,0,.15,.105)
   egg(shoulder,ink,0,-.56,.05,.136,.151,.16)
   pill(body,ink,side*.287,.106,.043,.201,.116,.293)
  }
  disc(body,ink,0,.97,0,.365,.236)
  part(body,rounded,large?ink:ivory,0,.602,0,.57,.43,.47)
  pill(body,large?accent:metal,0,.609,.459,.31,.145,.05)
  for(const x of [-1,0,1])pill(body,large?ink:paleLight,.109*x,.611,.518,.027,x?.046:.085,.013)
  if(large){
   const antenna=group(head,-.52,.63,-.11)
   antenna.rotation.z=.32
   disc(antenna,ink,0,.225,0,.041,.35)
   disc(antenna,metal,0,.111,0,.104,.15)
   egg(antenna,accent,0,.43,0,.14,.14,.14)
   cable(head,[[-1.24,-.21,.01],[-1.18,-.34,.58],[-.83,-.53,.84],[-.55,-.53,.926]],.033,ink)
   pill(head,metal,-.54,-.53,.925,.147,.069,.073)
   pill(head,accent,-.54,-.53,.99,.063,.013,.015)
  }else if(lead){
   egg(head,trim,0,.529,-.03,1.045,.412,.752)
   pill(head,accent,0,.54,.182,1.122,.078,.864)
   for(const x of [-.42,0,.42])egg(head,accent,x,.61,-.044,.09,x?.263:.369,.634)
  }else if(scout){
   const antenna=group(head,.47,.677,-.18)
   antenna.rotation.z=-.37
   disc(antenna,ink,0,.202,0,.037,.411)
   egg(antenna,ivory,0,.41,0,.133,.133,.133)
   // Optical loupe.
   const lensRig=group(body,.674,.838,.481)
   lensRig.rotation.z=-.37
   disc(lensRig,ink,0,-.321,0,.084,.61)
   part(lensRig,new T.TorusGeometry(.288,.055,10,32),metal,0,.132,0,1,1,1)
   disc(lensRig,new T.MeshPhongMaterial({color:0x99e5fb,transparent:true,opacity:.55}),0,.13,0,.249,.024).rotation.x=Math.PI/2
  }else if(mail){
   const parcel=group(body,0,.537,.581)
   parcel.rotation.z=.08
   pill(parcel,ivory,0,0,0,.507,.293,.051)
   for(const side of [-1,1]){
    const stripe=pill(parcel,trim,side*.212,.051,.05,.256,.027,.014)
    stripe.rotation.z=side*.55
   }
  }
  poses[id]={body,head,arms,lens,rim,yaw:spec.yaw,shift:0}
 }
 const links=[]
 function route(target,points){
  const segments=points.map(([x,z])=>[x,.062,z])
  cable(scene,segments,.112,path)
  const line=cable(scene,segments.map(([x,y,z])=>[x,y+.081,z]),.081,white)
  const paint=glow(stations[target].color)
  cable(scene,segments.map(([x,y,z])=>[x,y+.149,z]),.034,metal)
  const message=group(scene)
  // The courier follows the channel during a real step. The review
  // phase never moves a payload until the owner approves the draft.
  message.rotation.x=-pitch
  pill(message,ink,0,0,0,.294,.219,.057)
  pill(message,paint,0,0,.027,.269,.194,.057)
  for(const side of [-1,1]){
   pill(message,ink,side*.107,.026,.085,.142,.023,.01).rotation.z=side*.576
  }
  const dots=Array.from({length:5},(_,i)=>{
   const dot=disc(scene,paint,0,0,0,.044,.021)
   dot.position.copy(line.getPointAt(.29+i*.105))
   dot.position.y+=.106
   return dot
  })
  links.push({target,line,message,dots})
 }
 for(const id of ids)desk(id)
 route('scout',[[-3.36,0],[-3.38,-2.48],[-2.91,-3.84],[-1.94,-4.07],[.08,-4.07]])
 route('referrer',[[-3.36,0],[-1.63,-.3],[.34,-.58],[3.55,-.47]])
 route('reviewer',[[-3.36,0],[-1.78,1.5],[-1.56,2.7],[-1.05,3.4],[.06,4]])
 function plant(x,z,scale,hue){
  const base=group(scene,x,0,z)
  base.scale.setScalar(scale)
  shade(base,.08,.003,.08,.59,.65,.26)
  shade(base,.13,.004,-.33,.63,.8,.13)
  part(base,new T.CylinderGeometry(.296,.236,.44,32),ivory,0,.225,0,1,1,1)
  disc(base,enamel(0x404437),0,.446,0,.27,.023)
  for(let i=0;i<8;i++){
   const leaf=group(base,0,.47)
   leaf.rotation.y=i*2.4
   const step=i/8
   const h=.17+step*.296
   const stem=group(leaf,0,0,.026)
   stem.rotation.x=1.18-step
   egg(stem,enamel(hue[i%hue.length]),0,h*.854,.03,.106,h,.073)
  }
 }
 plant(3.34,4.12,1.05,[0x5e8f40,0x8ab745,0xa4c366,0x397b57])
 plant(3.99,3.64,.61,[0x238a6f,0x39a47e,0x4e7e60])
 plant(-4.64,-5.14,1.01,[0x397356,0x62a34e,0x97c748])
 // Desktop props are kept outside the route corridors.
 const studio=group(scene,3.6,0,-5.60)
 studio.rotation.y=-.45
 shade(studio,0,.002,0,1.05,.94,.32,1)
 pill(studio,metal,0,.099,0,.68,.092,.46)
 pill(studio,gray,0,.18,0,.649,.058,.42)
 const display=group(studio,0,.258,.043)
 display.rotation.x=-.32
 pill(display,ink,0,.424,0,.679,.436,.072)
 pill(display,enamel(0x415251),0,.433,.065,.609,.355,.027)
 for(const [i,h] of [.148,.26,.175,.376,.303,.47].entries()){
  pill(display,i===5?bright:enamel(0x76c9ac),-.437+i*.166,h/2+.17,.099,.048,h/2,.012)
 }
 const files=group(scene,-3.57,0,4.20)
 files.rotation.y=.5
 shade(files,0,.002,0,1,.81,.22,1)
 for(let i=0;i<3;i++){
  const doc=group(files,0,.083+.142*i)
  doc.rotation.y=i*.09
  pill(doc,[ink,enamel(0xf29b58),enamel(0xb7d757)][i],0,0,0,.63,.083,.398)
  pill(doc,ivory,.013,.004,.029,.61,.049,.393)
  if(i===2)pill(doc,white,.15,.086,.04,.29,.013,.117)
 }
 let active=false,animate=false,frame=0,last=0,elapsed=0,over=null,start=0,previous,dead=false
 function draw(){
  if(!active||dead||!canvas.width)return
  const {event,selected}=state()
  if(event!==previous){start=elapsed;previous=event}
  const stepTime=elapsed-start
  const approved=event.phase==='completed'&&!!event.delivered
  const moving=event.phase==='running'||(approved&&animate&&stepTime<=.75)
  const u=animate?Math.min(1,stepTime/.75):1
  const eased=u*u*(3-2*u)
  for(const [i,id] of ids.entries()){
   const {body,head,arms,lens,rim,yaw}=poses[id]
   const talking=moving&&event.from===id
   const listening=moving&&event.to===id
   const lead=talking||listening
   const focus=id===over||lead||id===selected&&!moving
   const other=stations[talking?event.to:event.from]
   const target=lead&&other?Math.sign(other.x-stations[id].x):0
   const tick=elapsed+i*1.61
   const sway=animate?Math.sin(tick*1.57):0
   const shift=animate?Math.sin(Math.PI*eased):0
   const blink=tick%4.2
   const intent=target*.33*shift
   const reach=lead ? .358*shift : 0
   body.position.set(target*reach,(focus ? .046 : 0)+.022*sway+reach*.42,reach*.51)
   body.rotation.set(0,yaw+intent+.025*sway,0)
   head.rotation.set(-.16+.02*sway+.09*shift*Number(lead),intent,-.05*sway)
   arms[0].rotation.z=-.333-.057*sway-(talking&&target<0 ? 1.05*shift : 0)
   arms[1].rotation.z=.332+.042*sway+(talking&&target>0 ? 1.05*shift : 0)
   lens.uniforms.blink.value=animate?Math.min(1,Math.abs(blink-3.5)*9.5):1
   lens.uniforms.gaze.value.set(.044*sway+target*.13,.015)
   rim.color.set(focus?stations[id].trim:stations[id].color)
  }
  for(const {target,line,message,dots} of links){
   const forward=event.to===target
   const use=moving&&(forward||event.from===target)
   message.visible=use
   if(use){
    const point=animate?eased:.5
    const lift=Math.sin(point*Math.PI)
    message.position.copy(line.getPointAt(.255+.49*(forward?point:1-point)))
    // The middle channel passes beneath the scout label on narrow screens.
    const middle=target==='referrer'
    const compact=world.clientWidth<=420
    message.position.y+=middle ? .21+.055*lift : .29+.59*lift
    if(middle&&compact)message.position.z+=.212*lift
    message.rotation.z=(point-.5)*(forward?-.33:.33)
    message.scale.setScalar(middle ? .67+.36*lift : (.6+lift*.66)*Math.max(1,480/world.clientWidth))
   }
   for(const [i,dot] of dots.entries())dot.scale.y=use ? .045+.015*Math.cos((i*.13-elapsed)*9) : .018
  }
  renderer.render(scene,camera)
  still.hidden=true
  world.parentNode.dataset.mode='3d'
 }
 function tick(now){
  const busy=state().event.phase==='running'||elapsed-start<.85
  if(now-last>=1000/(busy?26:12)){
   if(last)elapsed+=Math.min(.12,(now-last)/1000)
   last=now;draw()
  }
  frame=requestAnimationFrame(tick)
 }
 function handleLost(){lost()}
 canvas.addEventListener('webglcontextlost',handleLost)
 world.prepend(canvas)
 return {
  draw,
  size(){
   const {clientWidth:w,clientHeight:h}=world
   if(!w||!h)return
   renderer.setPixelRatio(Math.min(Math.max(1.5,devicePixelRatio),2,1640/w))
   renderer.setSize(w,h,false)
   draw()
  },
  show(shown,motion){
   cancelAnimationFrame(frame)
   active=shown;animate=motion;last=0
   draw()
   if(active&&animate)frame=requestAnimationFrame(tick)
  },
  hover(id){over=id;draw()},
  dispose(){
   if(dead)return
   dead=true;cancelAnimationFrame(frame)
   canvas.removeEventListener('webglcontextlost',handleLost)
   const resources=new Set()
   scene.traverse(obj=>{if(obj.isMesh){resources.add(obj.geometry);resources.add(obj.material)}})
   for(const r of resources)r.dispose()
   renderer.dispose()
   if(!gl.isContextLost())renderer.forceContextLoss()
   canvas.remove()
  }
 }
}
