// Browser-only directory evidence. External links open on explicit user action.
// Directory claims stay outside the employer job feed. The company search
// tool receives only attributed company names, sectors, cities and sources.
const normalize=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'')
const key=row=>row.city+'|'+normalize(row.name)
let data,fetching
export async function startupCatalog(points){
 if(!fetching)fetching=fetch('/assets/startup-index.json',{credentials:'omit',signal:AbortSignal.timeout(20000)})
  .then(res=>{if(!res.ok)throw Error();return res.json()})
  .then(index=>{
   if(!Array.isArray(index.rows))throw Error()
   data=index
   return index.rows.map(record=>{
    const source=index.sources[record.sources[0]]
    return {name:record.name,city:record.city,sector:record.sector,lead:record,
     careers:record.career||record.site||record.profile||source[1],directoryOnly:true}
   })
  }).catch(()=>{fetching=null;return []})
 const rows=await fetching
 if(points&&data)for(const [name,point] of Object.entries(data.points)){
  if(!Object.hasOwn(points,name)&&Array.isArray(point)&&point.length===2&&point.every(Number.isFinite))points[name]=point
 }
 return rows
}

export function combineCompanies(employers,leads){
 const known=new Map(leads.map(row=>[key(row),row]))
 const seen=new Set()
 const rows=employers.map(row=>{
  const id=key(row)
  seen.add(id)
  const match=known.get(id)
  return match?{...row,lead:match.lead}:row
 })
 return rows.concat(leads.filter(row=>!seen.has(key(row))))
}
export function leadTerms(s){
 const d=s.lead
 return d?[d.area,d.stage,d.site,...(d.tags||[]),...(d.leads||[]).map(pair=>pair[0])]:[]
}
export function linkLabel(s){
 return !s.directoryOnly?'careers':s.lead.career?'career link':s.lead.site?'website':'directory'
}
function element(tag,caption){
 const el=document.createElement(tag)
 if(caption)el.textContent=caption
 return el
}
function external(text,url){
 const a=element('a',text+' ↗')
 a.href=url
 a.target='_blank'
 a.rel='noopener noreferrer'
 return a
}
export function showEvidence(parent,s){
 const d=s.lead
 if(!d)return
 const block=element('section')
 block.className='company-evidence'
 const labels=[d.area,d.stage,d.founded&&'Founded '+d.founded,d.size&&d.size+' staff',...(d.tags||[])]
 const location=d.point?'Approximate area from '+data.sources[d.pointSource][0]:'City-level location'
 block.append(element('h3','Directory evidence'),element('small','Collected '+d.observed+' · '+location+'. Confirm details with the company.'))
 if(labels.some(Boolean))block.append(element('p',[...new Set(labels.filter(Boolean))].join(' · ')))
 if(d.site&&d.site!==s.careers)block.append(external('Company website',d.site))
 if(d.career&&d.career!==s.careers)block.append(external('Listed career page',d.career))
 if(d.profile&&d.profile!==s.careers)block.append(external('Directory profile',d.profile))
 for(const id of d.sources){
  const [name,url]=data.sources[id]
  block.append(external(name,url))
 }
 if(d.leads?.length){
  const details=element('details')
  details.append(element('summary',d.leads.length+' unverified job links'),element('p','Reported by a directory. Location and availability may differ. Excluded from hiring counts and agent matches.'))
  for(const [name,url] of d.leads)details.append(external(name,url))
  block.append(details)
 }
 parent.append(block)
}
export function sourceLibrary(){
 const details=element('details')
 details.className='source-library'
 details.append(element('summary',data?'Directory sources · '+Object.keys(data.sources).length:'Directory snapshot unavailable'))
 if(!data)return details
 const counts=new Map()
 for(const row of data.rows)for(const id of row.sources)counts.set(id,(counts.get(id)||0)+1)
 details.append(element('p','Directory records are leads, not verified openings. Counts overlap across sources. Reference links have no imported listings.'))
 const list=element('div')
 const filter=element('input')
 filter.type='search'
 filter.placeholder='Find a directory by city or name'
 filter.setAttribute('aria-label','Search directory sources')
 const feedback=element('small')
 feedback.setAttribute('role','status')
 for(const [id,[name,url]] of Object.entries(data.sources)){
  const a=external(name,url)
  a.append(element('small',counts.has(+id)?counts.get(+id)+' company locations':'Reference only'))
  list.append(a)
 }
 filter.oninput=()=>{
  const term=filter.value.trim().toLowerCase()
  let matches=0
  for(const item of list.children){
   item.hidden=!(item.textContent+' '+item.hostname).toLowerCase().includes(term)
   if(!item.hidden)matches++
  }
  feedback.textContent=matches+' of '+list.childElementCount+' sources'
 }
 details.append(filter,feedback,list)
 return details
}
export async function publicCompanyLeads(){
 const rows=await startupCatalog()
 return rows.map(({name,city,sector,lead})=>({
  name,city,sector,source:lead.profile||data.sources[lead.sources[0]][1],
  evidence:'Unverified directory listing',observed:lead.observed
 }))
}
// Build only one page of DOM at a time, including within a selected city.
export function paged(root,rows,render,limit=32){
 root.replaceChildren()
 let offset=0
 const more=element('button')
 more.type='button'
 more.className='directory-next'
 function draw(focus){
  const visible=rows.slice(offset,offset+limit).map(render)
  offset+=visible.length
  more.remove()
  root.append(...visible)
  if(offset<rows.length){
   more.textContent='Show more companies · '+(rows.length-offset)+' remaining'
   root.append(more)
  }
  if(focus&&visible.length){
   visible[0].tabIndex=-1
   visible[0].focus({preventScroll:true})
  }
 }
 more.onclick=()=>draw(true)
 draw(false)
}
