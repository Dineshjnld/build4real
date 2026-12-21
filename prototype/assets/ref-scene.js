import * as T from './three.module.min.js'
export function paint(canvas,active,unlocked){
 if(!canvas.isConnected||!canvas.getContext('webgl2'))return
 const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 r.setPixelRatio(Math.min(devicePixelRatio,1.6))
 const s=new T.Scene(),c=new T.OrthographicCamera(-1,1,1,-1,.1,1000)
 c.position.z=300
 const mesh=(g,color)=>{const m=new T.Mesh(g,new T.MeshStandardMaterial({color,metalness:.32,roughness:.32}));s.add(m);return m}
 const light=new T.DirectionalLight(0xffffff,3.8)
 light.position.set(-2,4,4);s.add(light,new T.HemisphereLight(0xeaffff,0x5251f0,2))
 const agents=[mesh(new T.TorusKnotGeometry(20,6,128,14),0x7de7ff),mesh(new T.TorusKnotGeometry(20,6,128,14,3,2),0xbf9aff)]
 const gate=mesh(new T.OctahedronGeometry(21),unlocked?0x39ecaa:0xffc065)
 const dot=mesh(new T.SphereGeometry(4),0xffffff)
 dot.visible=active
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let w=0,t0=performance.now(),start=t0
 function frame(t){
  if(!canvas.isConnected){
   s.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});r.dispose();return
  }
  if(!document.hidden&&(!w||w!==canvas.clientWidth||!reduced&&t0-start<1100&&t-t0>35)){
   t0=t;w=canvas.clientWidth
   const phase=Math.min(1,(t-start)/1100)
   dot.visible=active&&!reduced&&phase<1
   if(w&&r.domElement.width!==Math.floor(w*r.getPixelRatio())){
    r.setSize(w,112,false);Object.assign(c,{left:-w/2,right:w/2,top:56,bottom:-56});c.updateProjectionMatrix()
   }
   agents.forEach((a,i)=>{a.position.x=(i?1:-1)*w/3;a.rotation.set(.4,(reduced?0:phase)*.6*(i?-1:1),.3);a.scale.setScalar(Math.min(1,w/360))})
   gate.rotation.y=(reduced?0:phase)*.9
   dot.position.x=(phase*2-1)*Math.max(0,w/3-32)
   r.render(s,c)
  }
  requestAnimationFrame(frame)
 }
 frame(t0)
}
