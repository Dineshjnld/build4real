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
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
// Smooth window: 0 outside [a,b], 1 inside, with soft edges of width ramp.
const seg=(x,a,b,ramp=.16)=>clamp((x-a)/ramp)*clamp((b-x)/ramp)
const easeInOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2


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
 const demo=document.createElement('span')
 demo.className='af-demo'
 demo.textContent='Team walk demo'
 demo.hidden=true
 shell.append(demo)
 const nodes={},hits={}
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
  hits[id]=hit
  hit.className='af-hit'
  hit.setAttribute('aria-hidden','true')
  Object.assign(hit.style,{left,top})
  hit.style.setProperty('--af-scale',desk.radius)
  hit.addEventListener('click',()=>node.click(),opts)
  node.style.setProperty('--af-id',desk.color)
  node.style.setProperty('--af-dial',desk.trim)
  node.addEventListener('click',()=>{select(id);onSelect?.(id)},opts)
  node.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
   const target={ArrowUp:'scout',ArrowDown:'reviewer',ArrowLeft:'owner',ArrowRight:'referrer'}[e.key]
   if(!target)return
   e.preventDefault()
   nodes[target].focus()
  },opts)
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
  demo.hidden=true
  for(const hit of Object.values(hits))hit.style.translate=''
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
   model=createFloor(T,world,still,hits,demo,()=>({selected,event}),fallback)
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
   const transfer=ids.includes(event.from)&&ids.includes(event.to)&&event.from!==event.to&&
    (event.phase==='running'||event.phase==='completed'&&event.delivered===true)
   shell.toggleAttribute('data-transfer',transfer)
   for(const id of ids){
    const node=nodes[id]
    node.dataset.flow=event.to===id?'to':event.from===id?'from':'idle'
   }
   ping?.remove()
   if(transfer){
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

function createFloor(T,world,still,hits,demo,state,lost){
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
 const plane=new T.PlaneGeometry(2,2),ringGeo=new T.RingGeometry(.8,1,64)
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
 // Soft additive light pools drawn on transparent planes. No post-processing
 // pass is needed, so they cost almost nothing on integrated GPUs.
 function pool(color){
  return new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{color:{value:new T.Color(color)},amount:{value:0}},
   vertexShader:'varying vec2 v; void main(){v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;uniform vec3 color;uniform float amount;void main(){float d=length(v);gl_FragColor=vec4(color,amount*pow(max(1.-d,0.),2.4));\n#include <colorspace_fragment>\n}'
  })
 }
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
  const haloMesh=part(base,halo,rim,0,.467,0,1,1,1)
  haloMesh.rotation.x=Math.PI/2
  const contact=group(station)
  shade(contact,0,0,0,.79,.77,.48)
  const reflection=pool(spec.color)
  part(contact,plane,reflection,0,.006,0,1.16,1.16,1).rotation.x=-Math.PI/2
  shade(contact,.07,.001,-.24,1.06,.99,.18)
  shade(contact,-.02,.002,.055,.514,.456,.33)
  // Station light pool and launch/receive pulse rings sit above the pad.
  const padGlow=pool(spec.color)
  part(station,plane,padGlow,0,.483,0,.94*spec.radius,.94*spec.radius,1).rotation.x=-Math.PI/2
  const ring=(y,trimmed)=>{
   const mat=new T.MeshBasicMaterial({color:trimmed?spec.trim:spec.color,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide})
   const mesh=new T.Mesh(ringGeo,mat)
   mesh.rotation.x=-Math.PI/2
   mesh.position.y=y
   mesh.visible=false
   station.add(mesh)
   return mesh
  }
  const sendRing=ring(.487,true),recvRing=ring(.495,false)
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
  const arms=[],forearms=[],feet=[]
  for(const side of [-1,1]){
   const pod=group(head,side*.985,-.04)
   pod.rotation.z=-side*Math.PI/2
   disc(pod,ink,0,.03,0,.38,.154)
   egg(pod,large?accent:ivory,0,.145,0,.35,.17,.35)
   disc(pod,trim,0,.278,0,.214,.06)
   disc(pod,large?ink:metal,0,.311,0,.137,.026)
   const shoulder=group(body,side*.63,.85)
   const forearm=group(shoulder,0,-.33)
   arms.push(shoulder);forearms.push(forearm)
   egg(shoulder,ink,0,0,0,.15,.166,.158)
   part(shoulder,rounded,large?accent:ivory,0,-.17,0,.166,.245,.21)
   disc(forearm,metal,0,-.124,0,.15,.105)
   part(forearm,rounded,large?accent:ivory,0,-.2,0,.158,.17,.2)
   egg(forearm,ink,0,-.23,.05,.136,.151,.16)
   feet.push(pill(pivot,ink,side*.287,.106,.043,.201,.116,.293))
  }
  disc(body,ink,0,.97,0,.365,.236)
  part(body,rounded,large?ink:ivory,0,.602,0,.57,.43,.47)
  pill(body,large?accent:metal,0,.609,.459,.31,.145,.05)
  for(const x of [-1,0,1])pill(body,large?ink:paleLight,.109*x,.611,.518,.027,x?.046:.085,.013)
  let antenna=null,parcel=null
  if(large){
   antenna=group(head,-.52,.63,-.11)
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
   antenna=group(head,.47,.677,-.18)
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
   parcel=group(body,0,.537,.581)
   parcel.rotation.z=.08
   pill(parcel,ivory,0,0,0,.507,.293,.051)
   for(const side of [-1,1]){
    const stripe=pill(parcel,trim,side*.212,.051,.05,.256,.027,.014)
    stripe.rotation.z=side*.55
   }
  }
  poses[id]={station,contact,reflection,pivot,body,head,arms,forearms,feet,lens,rim,halo:haloMesh,antenna,parcel,padGlow,sendRing,recvRing,
   destination:null,departure:0,x:0,z:0}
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
  const msgGlow=pool(stations[target].color)
  part(message,plane,msgGlow,0,0,-.035,.7,.54,1)
  const trailMat=new T.MeshBasicMaterial({color:stations[target].color,transparent:true,opacity:.88})
  const trail=Array.from({length:4},()=>{
   const dot=new T.Mesh(sphere,trailMat)
   dot.visible=false
   scene.add(dot)
   return dot
  })
  const dots=Array.from({length:5},(_,i)=>{
   const dot=disc(scene,paint,0,0,0,.044,.021)
   dot.position.copy(line.getPointAt(.29+i*.105))
   dot.position.y+=.106
   return dot
  })
  links.push({target,line,message,dots,trail,msgGlow})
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
   leaves.push({leaf,base:i*2.4,phase:x*.7+z*.4+i*.55})
  }
 }
 const leaves=[]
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
 const monitorBars=[]
 for(const [i,h] of [.148,.26,.175,.376,.303,.47].entries()){
  const bar=pill(display,i===5?bright:enamel(0x76c9ac),-.437+i*.166,h/2+.17,.099,.048,h/2,.012)
  monitorBars.push([bar,h/2])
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
 // A holographic draft card only appears while the owner reviews a private
 // reply. It carries no text, just a composing shimmer.
 const holo=group(scene,-2.1,3.25,.18)
 holo.rotation.x=-pitch
 holo.visible=false
 const holoGlow=pool(0xd5fb55)
 part(holo,plane,holoGlow,0,0,-.035,.72,.5,1)
 const holoFrame=new T.MeshBasicMaterial({color:0x9fca2e,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide})
 const holoSheet=new T.MeshBasicMaterial({color:0xfbffec,transparent:true,opacity:.96,depthWrite:false,side:T.DoubleSide})
 const holoLine=new T.MeshBasicMaterial({color:0x3a4a2c})
 const holoAccent=new T.MeshBasicMaterial({color:0x3d7a2e})
 part(holo,plane,holoFrame,0,0,0,.6,.39,1)
 part(holo,plane,holoSheet,0,0,.014,.565,.36,1)
 pill(holo,holoAccent,-.28,.25,.034,.24,.034,.012)
 pill(holo,holoLine,-.16,.11,.034,.36,.022,.012)
 pill(holo,holoLine,-.21,.02,.034,.31,.022,.012)
 pill(holo,holoLine,-.25,-.07,.034,.27,.022,.012)
 pill(holo,holoAccent,-.42,-.24,.034,.13,.034,.012)
 const holoDots=[0,1,2].map(i=>egg(holo,holoAccent,.24+i*.095,-.24,.036,.045,.045,.02))
 const holoSparks=[0,1,2].map(i=>egg(holo,glow(i===1?0xffffff:0xa6d92a),0,0,.06,.05,.05,.05))
 const holoState={group:holo,glow:holoGlow,dots:holoDots,sparks:holoSparks}
 // The card floats near the colleague the draft is addressed to, clear of
 // robot silhouettes and the raised station pads.
 const holoAnchor={scout:[-2.0,3.34,.14],referrer:[1.9,3.0,-1.35],reviewer:[-1.35,2.75,3.6]}
 // One visitor at a time keeps the middle aisle clear. Coordinates are
 // world-space stops on the open floor, outside the raised platforms.
 const visits=[
  ['owner','referrer',1.08,-.32],['scout','reviewer',-1.3,1.32],
  ['referrer','owner',-.84,-.55],['reviewer','scout',1.48,-1.65]
 ]
 const reviewStops={scout:[-1.19,-1.72],reviewer:[-1.24,1.52],referrer:[-.84,-.55]}
 let walking=false
 const palette={}
 for(const id of ids){
  palette[id]={base:new T.Color(stations[id].color),trim:new T.Color(stations[id].trim),bright:new T.Color(stations[id].color).lerp(new T.Color(0xffffff),.52)}
 }
 const faceYaw=(fromId,toId)=>{
  const a=stations[fromId],b=stations[toId]
  return clamp(Math.atan2(b.x-a.x,b.z-a.z),-.92,.92)
 }
 const tmp=new T.Vector3()
 // Follow the actual performers, including a return from an approval stop.
 // Floor lights stay on the physical channel below the airborne courier.
 const origin=new T.Vector3(),destination=new T.Vector3()
 function chest(out,id){
  const s=stations[id]
  out.set(s.x,s.scale*.88,s.z).add(poses[id].pivot.position)
 }
 function flight(out,u){
  const lift=Math.sin(Math.PI*u)
  out.lerpVectors(origin,destination,.17+.66*u)
  out.y+=.58*lift
  out.z+=.34
  return lift
 }
 let active=false,animate=false,frame=0,last=0,elapsed=0,over=null,start=0,previous,dead=false
 function draw(){
  if(!active||dead||!canvas.width)return
  const {event,selected}=state()
  if(event!==previous){start=elapsed;previous=event}
  const raw=event.phase,phase=raw||'idle'
  const t=animate?Math.max(0,elapsed-start):0
  const approved=phase==='completed'&&event.delivered===true
  const live=phase==='running'||approved
  const review=phase==='review'
  const ending=phase==='failed'||phase==='declined'||phase==='cancelled'
  const from=event.from,to=event.to
  const pair=ids.includes(from)&&ids.includes(to)&&from!==to
  const travel=approved?.64:.72
  const progress=animate?easeInOut(clamp(t/travel)):1
  const arrivalAge=t-travel
  const arrived=live&&arrivalAge>=0
  const arrive=!animate?(approved?.45:0):arrived?clamp(arrivalAge/.1)*Math.exp(-Math.max(0,arrivalAge-.16)*3.1):0
  const speak=!animate?(live&&pair?1:0):live&&pair?seg(t,-.04,travel+.05,.14):0
  const listen=!animate?(live&&pair?1:0):live&&pair?seg(t,-.04,travel-.02,.12)*(1-clamp((t-travel)/.16)):0
  const reviewEnv=review?(animate?clamp(t/.28):1):0
  const oops=ending?(animate?clamp(t/.1)*Math.exp(-Math.max(0,t-.22)*2.2):.8):0
  const fade=live&&animate?1-clamp((t-(approved?travel+1.35:1.9))/.75):1
  const cycle=Math.floor(t/10),beat=t%10
  const visit=animate&&!raw&&selected==='owner'&&beat<6.1?visits[cycle%visits.length]:null
  const ambPair=visit
  const ambA=visit?seg(beat,3.05,4.32,.26):0
  const ambB=visit?seg(beat,4.42,5.91,.26):0
  walking=false
  for(const [i,id] of ids.entries()){
   const P=poses[id],spec=stations[id]
   const tick=elapsed+i*1.61
   const sway=animate?Math.sin(tick*1.57):0
   const seed=i*2.37+1
   let talk=0,listenEnv=0,think=0,cheerEnv=0,oopsEnv=0,ambTalk=0,ambListen=0,peerId=null,faceW=0
   if(live&&pair){
    if(id===from){
     talk=speak*fade
     peerId=to
     faceW=fade
    }
    if(id===to){
     listenEnv=listen*fade
     cheerEnv=clamp(arrive,0,1)
     peerId=from
     faceW=fade
    }
   }
   if(review){
    if(id==='owner'){
     think=reviewEnv
     if(event.peer){peerId=event.peer;faceW=.68*reviewEnv}
    }
    if(event.peer&&id===event.peer){
     listenEnv=Math.max(listenEnv,.75*reviewEnv)
     peerId='owner'
     faceW=Math.max(faceW,.85*reviewEnv)
    }
   }
   if(ending){
    if(id===from){oopsEnv=oops;peerId=to||null;faceW=Math.max(faceW,.35*oops)}
    if(pair&&id===to){listenEnv=Math.max(listenEnv,.22*oops);peerId=from;faceW=Math.max(faceW,.5*oops)}
   }
   if(ambPair&&(ambA+ambB>0)){
    if(id===ambPair[0]){ambTalk=ambA;ambListen=ambB;peerId=ambPair[1]}
    else if(id===ambPair[1]){ambTalk=ambB;ambListen=ambA;peerId=ambPair[0]}
    faceW=Math.max(faceW,clamp((ambTalk+ambListen)*.85,0,1))
   }
   const speaker=clamp(talk+ambTalk*.55,0,1)
   const listener=clamp(listenEnv+ambListen*.55,0,1)
   const mood=clamp(cheerEnv+ambTalk*.12,0,1)
   const other=peerId?stations[peerId]:null
   const visitorSpeaking=visit&&id===visit[0]
   const visitorListening=visit&&id===visit[1]
   const dx=other?(visitorListening?visit[2]:other.x)-(visitorSpeaking?visit[2]:spec.x):0
   const lookX=clamp(dx/6,-.22,.22)
   let yaw=spec.yaw
   if(peerId&&faceW>.001){
    const turn=faceYaw(id,peerId)
    yaw=spec.yaw+(turn-spec.yaw)*clamp(faceW)*.94
   }
   const focus=id===over||(live&&(id===from||id===to))||(review&&(id==='owner'||id===event.peer))||(ending&&t<1.4&&(id===from||id===to))||(id===selected&&!live&&!review)
   // Retarget from the current pose when a live turn interrupts a visit.
   const partner=live&&pair&&fade>0 ? (id===from?to:id===to?from:null)
    : review ? (id==='owner'?event.peer:id===event.peer?'owner':null)
    : !live&&!ending&&selected!=='owner' ? (id==='owner'?selected:id===selected?'owner':null) : null
   const visiting=visit?.[0]===id
   // The reviewer approaches the owner, but no delivery effect fires until approval.
   const stop=animate&&review&&event.peer===id&&reviewStops[id]
   const dest=stop?'review':visiting?'visit':animate&&stations[partner]?partner:null
   if(!animate||P.destination!==dest){
    P.destination=dest
    P.departure=elapsed
    P.x=animate?P.pivot.position.x:0
    P.z=animate?P.pivot.position.z:0
    P.heading=P.pivot.rotation.y
   }
   const target=stations[dest]||spec
   const vx=target.x-spec.x,vz=target.z-spec.z
   const distance=.52*spec.radius/(Math.hypot(vx,vz)||1)
   const mx=(stop?stop[0]-spec.x:visiting?visit[2]-spec.x:vx*distance)-P.x
   const mz=(stop?stop[1]-spec.z:visiting?visit[3]-spec.z:vz*distance)-P.z
   const length=Math.hypot(mx,mz)
   const u=animate?clamp((elapsed-P.departure)/Math.max(.58,length/2.55)):1
   const stride=u*u*(3-2*u)
   const gait=Math.min(1,length*2.5)*seg(u,0,1,.15)
   const swing=gait*Math.sin(2*Math.PI*stride*Math.max(1,Math.round(length/1.12)))
   const x=P.x+mx*stride,z=P.z+mz*stride
   const away=clamp((Math.hypot(x,z)/spec.radius-.88)/.62)
   const level=.476-.465*away*away*(3-2*away)
   P.pivot.position.set(x,level+.034,z)
   P.contact.position.set(x,level,z)
   P.reflection.uniforms.amount.value=gait*(.36+.33*Math.abs(swing))
   if(u<1&&length>.01)walking=true
   if(!animate||u<1||P.lastStride!==stride||P.width!==world.clientWidth){
    P.width=world.clientWidth
    hits[id].style.translate=(x/W*world.clientWidth)+'px '+((z*Math.sin(pitch)+(.476-level)*Math.cos(pitch))/H*world.clientHeight)+'px'
    P.lastStride=stride
   }
   if(visiting)yaw=clamp((stations[visit[1]].x-visit[2])*.5,-.92,.92)
   else if(visitorListening)yaw=spec.yaw+(clamp(dx*.5,-.92,.92)-spec.yaw)*faceW
   else if(stop)yaw=clamp(Math.atan2(stations.owner.x-stop[0],stations.owner.z-stop[1]),-.92,.92)
   else if(dest)yaw=faceYaw(id,dest)
   const heading=P.heading??yaw
   const facing=Math.atan2(mx,mz)
   const turn=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f
   yaw=length>1?turn(turn(heading,facing,easeInOut(clamp(u*5))),yaw,easeInOut(clamp((u-.76)/.24))):turn(heading,yaw,easeInOut(clamp(u*2)))
   for(const [index,foot] of P.feet.entries()){
    const step=(index?1:-1)*swing
    foot.position.y=.106+.135*Math.max(0,step)
    foot.position.z=.043+.16*step
    foot.rotation.x=-.24*step
   }
   const reach=animate?.09*speaker+.04*listener:0
   const hop=animate&&arrived&&live?Math.max(0,Math.sin(clamp(arrivalAge/.42)*Math.PI))*(1-clamp((arrivalAge-.3)/.12))*.15:0
   const launch=animate&&live&&pair&&id===from&&t<.28?Math.sin(clamp(t/.28)*Math.PI)*.03:0
   const lift=(focus?.034:0)+.022*sway+hop+launch-oopsEnv*.035-(think*.012)
   P.pivot.rotation.y=yaw
   P.body.position.set(.05*swing+.016*sway,lift+.054*Math.abs(swing),reach)
   P.body.rotation.set(.10*speaker*fade+.03*listener*fade+.05*cheerEnv-.07*oopsEnv-.035*think,0,animate?.022*sway:0)
   // Head: nods while listening, bobs while talking, shakes on failure.
   const nodPulse=animate?Math.max(0,Math.sin(elapsed*4.6+seed*1.3)):0
   let headPitch=-.16+.02*sway+.085*speaker*fade+.07*listener*fade*(.45+.55*nodPulse)
   if(think)headPitch+=think*(-.11+.025*Math.sin(elapsed*2.1+seed))
   if(cheerEnv&&animate)headPitch+=cheerEnv*.16*Math.sin(clamp(arrivalAge/.52)*Math.PI*2)
   headPitch+=oopsEnv*.15
   let headYaw=animate?.055*Math.sin(tick*.83):0
   if(ending)headYaw+=oopsEnv*.16*Math.sin(elapsed*16)
   if(think)headYaw+=think*.10
   const headRoll=(animate?-.05*Math.sin(tick*.9):0)+listener*.05*Math.sin(elapsed*2.6+seed)+think*.06
   P.head.rotation.set(headPitch,headYaw,headRoll)
   // Visor expressions share one shader across the floor.
   P.lens.uniforms.blink.value=animate?Math.min(1,Math.abs(tick%4.2-3.5)*9.5):1
   P.lens.uniforms.gaze.value.set((animate?.04*sway:0)+lookX*faceW+think*.09,.015+think*.085+listener*.012)
   P.lens.uniforms.talk.value=animate?clamp(speaker*(.25+.75*Math.max(0,Math.sin(elapsed*14.5+seed*2.1)))*(.55+.45*(.5+.5*Math.sin(elapsed*5.3+seed))),0,1):0
   P.lens.uniforms.listen.value=clamp(listener+think*.35,0,1)
   P.lens.uniforms.cheer.value=mood
   // Arms: the hand on the addressed side gestures, drafts, or waves.
   const gi=dx>=0?1:0
   const gWave=animate?Math.sin(elapsed*8.2+seed):0
   const gWave2=animate?Math.sin(elapsed*8.2+seed+1.1):0
   const talkArm=clamp(speaker*fade*(.72+.28*Math.sin(elapsed*5.4+seed*.6)),0,1)
   for(const [ai,shoulder] of P.arms.entries()){
    const side=ai?1:-1,forearm=P.forearms[ai]
    let raiseZ=0,bendZ=0,raiseX=0
    if(ai===gi){
     raiseZ+=talkArm*(.80+.14*gWave)
     bendZ+=talkArm*(-.34*Math.max(0,gWave2)+.14)
     raiseX+=-talkArm*.26
     raiseZ+=ambTalk*(.34+.10*gWave)
     bendZ+=ambTalk*(-.12+.16*gWave2)
     raiseZ+=think*.56
     bendZ+=think*-1.55
     raiseX+=think*-.22
     raiseZ+=cheerEnv*(.5+.16*Math.sin(elapsed*11+seed))
     bendZ+=cheerEnv*.2*Math.sin(elapsed*11+seed+.8)
     raiseX+=cheerEnv*-.14
     raiseZ+=ambListen*.08
     bendZ+=ambListen*.14
    }else{
     raiseZ+=talkArm*.06
     raiseZ+=think*.12
     bendZ+=think*-.36
     raiseZ+=cheerEnv*.12
    }
    raiseZ+=-oopsEnv*.16
    shoulder.rotation.set(raiseX+.38*side*swing,0,side*(.333+.05*sway+raiseZ))
    forearm.rotation.set(0,0,side*bendZ)
   }
   if(P.antenna){
    const baseZ=id==='owner'?.32:-.37
    P.antenna.rotation.z=baseZ+(animate?.10*Math.sin(elapsed*3.1+seed)*talkArm+.07*gWave*talkArm-.2*oopsEnv+.12*Math.sin(elapsed*12+seed)*cheerEnv:0)
   }
   if(P.parcel){
    P.parcel.position.y=.537+(animate?.02*sway+.03*cheerEnv*Math.sin(elapsed*12+seed):0)
    P.parcel.rotation.z=.08+(animate?.04*Math.sin(tick*1.2):0)
   }
   // Pad light: base color shifts toward the saturated trim and a brighter
   // variant when the agent is addressed, speaking or celebrating.
   P.rim.color.copy(palette[id].base)
   if(focus)P.rim.color.lerp(palette[id].trim,.55)
   P.rim.color.lerp(palette[id].bright,clamp(talkArm*.5+cheerEnv*.55+think*.4+ambTalk*.15,0,.75))
   P.halo.scale.setScalar(1+(animate?.02*Math.sin(tick*1.4+seed):0)+.05*talkArm+.07*cheerEnv+.03*listener+(focus&&!live?.02:0))
   const padAmount=.02+(focus?.07:0)+(id===selected&&!live?.03:0)+.14*talkArm+.22*cheerEnv+.16*think+.06*listener+.06*ambTalk
   P.padGlow.uniforms.amount.value=clamp(padAmount,0,.55)
   // Launch and arrival rings.
   const pulse=(mesh,age,life)=>{
    if(!animate||age==null||age<0||age>=life){mesh.visible=false;return}
    const u=age/life,e=1-Math.pow(1-u,1.6)
    mesh.visible=true
    mesh.scale.setScalar(spec.radius*(.96+.52*e))
    mesh.material.opacity=.9*clamp(age/.03)*(1-u)*(1-u*.35)
   }
   pulse(P.sendRing,animate&&live&&pair&&id===from?t:null,.62)
   pulse(P.recvRing,animate&&live&&pair&&id===to?arrivalAge:null,.68)
  }
  demo.hidden=!(visit||(!raw&&walking&&selected==='owner'))
  // Links, couriers and their trails.
  if(live&&pair&&poses[from]&&poses[to]){
   chest(origin,from)
   chest(destination,to)
  }
  for(const link of links){
   const {target,line,message,dots,trail,msgGlow}=link
   const forward=to===target
   const use=live&&(animate||phase==='running')&&(forward?from==='owner':from===target&&to==='owner')
   const dir=forward?1:-1
   const mid=target==='referrer'
   const absorb=animate&&live&&arrivalAge>0?clamp(arrivalAge/.36):0
   const show=use&&(!animate?true:absorb<1)
   message.visible=show
   if(show){
    const point=animate?progress:1
    const lift=flight(message.position,point)
    message.position.y+=absorb*.16
    message.rotation.z=(point-.5)*(forward?-.33:.33)+absorb*dir*.7
    const pop=animate?clamp(t/.09):1
    const base=mid?.76+.4*lift:(.68+lift*.74)*Math.max(1,480/world.clientWidth)
    message.scale.setScalar(base*pop*(1-absorb)*(1-absorb))
    msgGlow.uniforms.amount.value=animate?.6+.3*lift:.26
   }
   for(const [k,dot] of trail.entries()){
    let ok=false
    if(animate&&use&&absorb<1&&t<travel+.05){
     const u=clamp((t-(k+1)*.042)/travel)
     if(u>.01){
      flight(dot.position,easeInOut(u))
      dot.scale.setScalar(Math.max(.001,(.09-k*.017)*(1-absorb)*clamp(t/.1)))
      ok=true
     }
    }
    dot.visible=ok
   }
   // Lit beads on the white channel either rest as studs or stream toward
   // the receiver while the link is carrying a message.
   const flowing=animate&&use&&t<travel+.6
   for(const [i,dot] of dots.entries()){
    if(flowing){
     const p=((i/5+t*1.35*dir+(forward?0:.42))%1+1)%1
     dot.position.copy(line.getPointAt(.07+.86*p,tmp))
     dot.position.y+=.106
     const edge=Math.pow(Math.sin(Math.PI*p),.6)
     dot.visible=edge>.03
     dot.scale.set(.044*(.8+.35*edge),.021*(2.4+1.7*Math.sin(elapsed*11+i)*edge),.044*(.8+.35*edge))
    }else{
     dot.visible=true
     dot.position.copy(line.getPointAt(.29+i*.105,tmp))
     dot.position.y+=.106
     dot.scale.set(.044,use?.048+.014*Math.cos((i*.13-elapsed)*9):.018,.044)
    }
   }
  }
  // Holographic draft while a reply waits for approval.
  const showHolo=review&&reviewEnv>.01
  holoState.group.visible=showHolo
  if(showHolo){
   const pop=animate?clamp(reviewEnv):1
   const float=animate?Math.sin(elapsed*2.4)*.045:0
   const anchor=holoAnchor[event.peer]||holoAnchor.scout
   holoState.group.position.set(anchor[0],anchor[1]+float,anchor[2])
   holoState.group.scale.setScalar(.55+.45*pop+(animate?.015*Math.sin(elapsed*2.9):0))
   holoState.group.rotation.y=animate?.09*Math.sin(elapsed*1.6):0
   holoState.glow.uniforms.amount.value=(.2+.06*(animate?Math.sin(elapsed*3.3):0))*pop
   for(const [j,d] of holoState.dots.entries()){
    const pulse=animate?Math.max(0,Math.sin(elapsed*6.2-j*.9)):j/2
    d.scale.set(.045,.02+.045*pulse,.02)
   }
   for(const [j,spark] of holoState.sparks.entries()){
    const a=(animate?elapsed*1.35:0)+j*2.094
    spark.position.set(Math.cos(a)*.82,Math.sin(a)*.5+.02,.06)
    spark.scale.setScalar((.7+.3*Math.sin(a*2))*pop*.05)
   }
  }
  // Quiet ambient motion keeps the room alive without competing with labels.
  if(animate){
   for(const [b,bh] of monitorBars)b.scale.y=bh*(1+.10*Math.sin(elapsed*2.3+bh*90))
   for(const leaf of leaves){
    leaf.leaf.rotation.y=leaf.base+.055*Math.sin(elapsed*.8+leaf.phase)
    leaf.leaf.rotation.x=.05*Math.sin(elapsed*1.1+leaf.phase)
   }
  }
  renderer.render(scene,camera)
  still.hidden=true
  world.parentNode.dataset.mode='3d'
 }
 let slowFrames=0,economy=false
 function resolution(width){
  return economy?Math.min(1,720/width):Math.min(Math.max(1.5,devicePixelRatio),2,1640/width)
 }
 function simplify(){
  economy=true
  const replacements=new Map([
   [sphere,new T.SphereGeometry(1,10,8)],
   [tube,new T.CylinderGeometry(1,1,1,16)],
   [rounded,shellGeometry(T,3.12,24,16)],
   [cap,shellGeometry(T,5.7,20,12)]
  ])
  scene.traverse(mesh=>{
   const replacement=replacements.get(mesh.geometry)
   if(replacement)mesh.geometry=replacement
  })
  for(const geometry of replacements.keys())geometry.dispose()
  renderer.setPixelRatio(resolution(world.clientWidth))
 }
 function tick(now){
  const t=elapsed-start
  const busy=walking||state().event.phase==='running'||t<1.15
  if(now-last>=1000/(busy?30:12)-.5){
   if(!economy&&last&&busy){
    slowFrames=now-last>85?slowFrames+1:0
    if(slowFrames>=5)simplify()
   }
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
   renderer.setPixelRatio(resolution(w))
   renderer.setSize(w,h,false)
   draw()
  },
  show(shown,motion){
   cancelAnimationFrame(frame)
   active=shown;animate=motion;last=0;slowFrames=0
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
