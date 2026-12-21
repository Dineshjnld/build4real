import {encode,mask,jsFit,loadFit} from './fit.js'
let batchFit=jsFit
export async function enableBatch(){
 try{
  const r=await fetch(new URL('./fit.wasm',import.meta.url),{credentials:'omit',redirect:'error'})
  if(!r.ok)return false
  batchFit=await loadFit(await r.arrayBuffer())
  return true
 }catch{return false}
}
const rows=[
['Fieldnote','Fix the seed exchange date filter','Python',90,'Mira','Dates near midnight appear on the wrong day. Normalize timestamps before filtering.','Add two passing tests for dates on either side of midnight.'],
['Harbor','Label the shelter search controls','React',60,'Alex','Give each search control a visible label and an accessible name.','Keyboard users can reach every field and screen readers announce its purpose.'],
['Fieldnote','Catch missing plot IDs','Python',120,'Mira','Reject empty identifiers before adding garden observations to the dataset.','A blank ID produces a row-level warning and valid rows are imported.'],
['Waymark','Parse trail distances','Rust',75,'Noor','Accept both km and mi in the trail importer and store metres.','Test conversion, rounding and unsupported units.'],
['Harbor','Add a printable supply list','React',150,'Alex','Adapt the shelter inventory page for monochrome printing.','Printed pages include all items and omit interactive controls.'],
['Waymark','Check duplicate route names','Rust',180,'Noor','Report duplicate trail names in the command-line import summary.','Include a fixture with mixed-case duplicates and compare the output.']
]
export const tasks=rows.map(([project,title,skill,minutes,reviewer,brief,done],i)=>({id:i+1,project,title,skill,minutes,reviewer,brief,done,revision:1,open:true}))
export function match(skills,minutes,source=tasks){
 const run=source.length>=4096?batchFit:jsFit
 const keep=run(encode(source),mask(skills),minutes)
 return source.filter((_,index)=>keep[index]).sort((a,b)=>a.minutes-b.minutes)
}
export function review(id,revision){
 const t=tasks.find(x=>x.id===id)
 return t?.open&&t.revision===revision?t:null
}
export function update(id,open){
 const t=tasks.find(x=>x.id===id)
 if(t&&t.open!==open){t.open=open;t.revision++}
}
