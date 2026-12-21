const origin='http://127.0.0.1:8747'
export const peer=origin+'/field_station'
export async function readStation(){
 const r=await fetch(origin+'/tasks',{signal:AbortSignal.timeout(4500),credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'})
 if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json'))throw Error('Partner response unavailable')
 const size=Number(r.headers.get('content-length'))
 if(!size||size>32768)throw Error('Unexpected response size')
 const rows=await r.json()
 if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid task list')
 const ids=new Set()
 return rows.map(({id,title,skill,minutes,brief,done,reviewer,revision,open})=>{
  if(!Number.isSafeInteger(id)||id<101||ids.has(id)||!Number.isSafeInteger(revision)||revision<1||
     !Number.isInteger(minutes)||minutes<1||minutes>10080||typeof open!=='boolean'||
     !['Rust','React','Python'].includes(skill)||![title,brief,done,reviewer].every(s=>typeof s==='string'&&s.trim()&&s.length<=320))
    throw Error('Invalid partner task')
  ids.add(id)
  return {partner:true,project:'Field Station',id,title,skill,minutes,brief,done,reviewer,revision,open}
 })
}
