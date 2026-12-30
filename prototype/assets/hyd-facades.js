import * as T from './three.module.min.js'

// Use the very same footprints and heights as the vector-tile extrusion
// layer. Window spacing, glazing and edge trim are illustrative materials.
export function facades(map,origin,unit){
 const source=map.getStyle().layers.find(l=>l.type==='fill-extrusion'&&l['source-layer']==='building')?.source
 if(!source)return
 const features=map.querySourceFeatures(source,{sourceLayer:'building'})
 const coords=[],colors=[],seen=new Set()
 const tint=new T.Color()
 function quad(a,b,c,d,color){
  const red=Math.round(255*Math.min(1,Math.max(0,color.r)))
  const green=Math.round(255*Math.min(1,Math.max(0,color.g)))
  const blue=Math.round(255*Math.min(1,Math.max(0,color.b)))
  for(const pt of [a,b,c,a,c,d]){
   coords.push(...pt)
   colors.push(red,green,blue)
  }
 }
 const palettes=[0xacc1c7,0xddd5c3,0x9cb6c3,0xc2c9c4,0xb9bfcc]
 let count=0
 for(const f of features){
  const g=f.geometry
  const h=Number(f.properties.render_height??f.properties.height??6)
  const base=Number(f.properties.render_min_height||0)
  if(h<5||h>300||base>=h)continue
  for(const polygon of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]){
   const ring=polygon[0]
   if(!ring?.length)continue
   const key=ring[0].join()+':'+ring.length
   if(seen.has(key))continue
   seen.add(key)
   const first=maplibregl.MercatorCoordinate.fromLngLat(ring[0])
   const distance=Math.hypot(first.x-origin.x,first.y-origin.y)/unit
   if(distance>550)continue
   const pts=ring.map(p=>{
    const m=maplibregl.MercatorCoordinate.fromLngLat(p)
    return [(m.x-origin.x)/unit,(m.y-origin.y)/unit]
   })
   // Limit finer architectural details to the street camera's immediate area.
   const near=distance<145
   const area=pts.slice(1).reduce((sum,[x,z],i)=>sum+pts[i][0]*z-pts[i][1]*x,0)
   const floors=Math.min(55,Math.max(1,Math.round((h-base)/3.7)))
   const step=(h-base)/floors,seed=Math.floor(Math.abs(pts[0][0]*31+pts[0][1]*7))
   for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z
    const len=Math.hypot(dx,dz)
    if(len<3)continue
    const sign=area<0?-1:1,nx=sign*dz/len,nz=-sign*dx/len
    const light=.67+.24*(nx*.72-nz*.65)
    const pt=(u,y,v)=>[x+dx*u+nx*v,y,z+dz*u+nz*v]
    function wall(a,b,y1,y2,v,hex,brightness){
     tint.setHex(hex).multiplyScalar(brightness)
     quad(pt(a,y1,v),pt(b,y1,v),pt(b,y2,v),pt(a,y2,v),tint)
    }
    wall(0,1,base,h,0,palettes[seed%5],light)
    wall(0,1,h-.38,h+.45,.06,0xe3e9e6,light+.18)
    if(near){
     // Continuous cap catches light at roof level. Recessed dark plinth below.
     tint.setHex(0xf0f1ea)
     quad(pt(0,h+.45,-.22),pt(1,h+.45,-.22),pt(1,h+.45,.14),pt(0,h+.45,.14),tint)
     wall(0,1,base,base+.42,.08,0x39505c,light)
     if(base===0&&len>10){
      const ledge=step*.94
      tint.setHex(0xa5bec4).multiplyScalar(light)
      quad(pt(0,ledge,0),pt(1,ledge,0),pt(1,ledge,.66),pt(0,ledge,.66),tint)
      wall(0,1,ledge-.14,ledge,.66,0x324758,light)
     }
    }
    const bays=Math.min(42,Math.max(1,Math.round(len/(h>18?3.1:4.4))))
    if(near&&len>8){
     for(let j=0;j<bays;j++){
      const u=(j+.5)/bays
      wall(u-.04/len,u+.04/len,base,h-.4,.08,0x283e47,light)
      wall(j/bays,j/bays+.16/len,base,h-.4,.1,0xe1eaeb,light)
     }
    }
    for(let floor=0;floor<floors;floor++){
     const y=base+floor*step
     for(let j=0;j<bays;j++){
      if(coords.length>650000)break
      const glint=((j*11+floor*3+seed)%13)/55
      const margin=h>15?.055:.17
      if(near&&floor===0&&base===0&&len>14&&j===Math.floor(bays/2)){
       const u=(j+.5)/bays
       wall(u-1.5/len,u+1.5/len,0,step*.9,.13,0x1d3846,light)
       wall(u-.05/len,u+.05/len,0,step*.9,.15,0xc0dadb,light)
       wall(u-1.6/len,u+1.6/len,step*.9,step*.96,.17,0xc99d60,light)
       continue
      }
      wall((j+margin)/bays,(j+1-margin)/bays,y+step*.22,y+step*.86,.035,
       h>15?0x49778a:0x536d77,light+.32*floor/floors+glint)
     }
     if(h>15)wall(0,1,y+step*.86,y+step*.93,.055,0xd1e0e4,light)
    }
    if(coords.length>650000)break
   }
   count++
   if(coords.length>650000)break
  }
  if(coords.length>650000)break
 }
 if(!count)return
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 geometry.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
 mesh.userData.buildings=count
 return mesh
}
