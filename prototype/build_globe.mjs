// Orthographic illustration. Rebuild with node prototype/build_globe.mjs.
// The dots represent land, never member locations or listing availability.
import {readFileSync,writeFileSync} from 'node:fs'
const file=name=>new URL('./assets/'+name,import.meta.url)
const {features}=JSON.parse(readFileSync(file('land.geojson')))
const paths=features.flatMap(f=>f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)
const rad=Math.PI/180
const pitch=24*rad
const cos=Math.cos,sin=Math.sin,points=[[],[],[]]
// Intersect each latitude with coastline rings, then sample filled spans.
for(let lat=-88;lat<90;lat+=1.62){
 const a=lat*rad
 const spans=[]
 for(const polygon of paths){
  const cuts=[]
  for(const ring of polygon){
   for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[u,v]=ring[i]
    if((y>lat)!==(v>lat))cuts.push(x+(u-x)*(lat-y)/(v-y))
   }
  }
  cuts.sort((a,b)=>a-b)
  for(let i=0;i+1<cuts.length;i+=2)spans.push([cuts[i],cuts[i+1]])
 }
 for(let lon=-180;lon<180;lon+=1.62/cos(a)){
  if(!spans.some(([l,r])=>l<=lon&&lon<=r))continue
  const b=(lon-63)*rad
  const x=cos(a)*sin(b),y=cos(pitch)*sin(a)-sin(pitch)*cos(a)*cos(b),z=sin(pitch)*sin(a)+cos(pitch)*cos(a)*cos(b)
  if(z<0.04)continue
  points[z<0.35?0:z<0.7?1:2].push('M'+(277+176*x).toFixed(1)+' '+(197-176*y).toFixed(1)+'h.01')
 }
}
const graticule=[]
for(let i=1;i<12;i++){
 const l=i*15*rad
 graticule.push('<ellipse cx="277" cy="197" rx="'+(176*Math.abs(cos(l))).toFixed(1)+'" ry="176"/>')
 if(i<7)graticule.push('<ellipse cx="277" cy="'+(197+156*cos(l)).toFixed(1)+'" rx="'+(176*sin(l)).toFixed(1)+'" ry="'+(71*sin(l)).toFixed(1)+'"/>')
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 544 292">
<defs>
 <radialGradient id="air"><stop stop-color="#17dcfc" stop-opacity=".6"/><stop offset=".77" stop-color="#128dfb" stop-opacity=".64"/><stop offset=".87" stop-color="#118fea" stop-opacity=".27"/><stop offset="1" stop-color="#2c9dff" stop-opacity="0"/></radialGradient>
 <radialGradient id="sea" cx=".58" cy=".67" r=".72"><stop stop-color="#071731"/><stop offset=".7" stop-color="#103e78"/><stop offset=".92" stop-color="#1069a2"/><stop offset="1" stop-color="#48dceb"/></radialGradient>
 <linearGradient id="land" x2=".4" y2="1"><stop stop-color="#c4fff7"/><stop offset=".48" stop-color="#55ffdc"/><stop offset="1" stop-color="#63aaff"/></linearGradient>
 <linearGradient id="arc"><stop stop-color="#63c8ff" stop-opacity=".18"/><stop offset=".5" stop-color="#abfff6"/><stop offset="1" stop-color="#4dddfd" stop-opacity=".15"/></linearGradient>
 <radialGradient id="pin"><stop stop-color="white"/><stop offset=".16" stop-color="#ffffff"/><stop offset=".25" stop-color="#8cfff3"/><stop offset="1" stop-color="#00dcc5" stop-opacity="0"/></radialGradient>
 <clipPath id="disc"><circle cx="277" cy="197" r="176"/></clipPath>
</defs>
<circle cx="277" cy="197" r="220" fill="url(#air)"/>
<circle cx="277" cy="197" r="176" stroke="#98faff" stroke-width="1.2" fill="url(#sea)"/>
<g clip-path="url(#disc)">
 <g stroke="#a0efff" opacity=".18" stroke-width=".65" fill="none">${graticule.join('')}</g>
 <g stroke="url(#land)" stroke-linecap="round">${points.map((group,i)=>'<path d="'+group.join('')+'" stroke-width="'+[1.7,2.25,2.75][i]+'"/>').join('')}</g>
</g>
<g stroke="url(#arc)" fill="none">
 <ellipse cx="275" cy="166" rx="257" ry="94" transform="rotate(-16 275 166)" opacity=".65"/>
 <ellipse cx="282" cy="170" rx="248" ry="114" transform="rotate(19 282 170)" stroke-dasharray="2 6" opacity=".7"/>
 <path d="M165 143 Q235 16 338 193 M338 193 Q392 66 463 147 M213 230 Q285 130 385 150 M176 99 Q271 12 396 94" opacity=".85" stroke-width="1.3"/>
</g>
${[[165,143],[338,193],[463,147],[213,230],[385,150],[176,99],[396,94],[63,248],[471,63]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="13" fill="url(#pin)"/><circle cx="'+x+'" cy="'+y+'" r="9" fill="none" stroke="#a4fff7" opacity=".6"/>').join('')}
</svg>`
writeFileSync(file('agent-earth.svg'),svg)
