// Only request same-origin, prebuilt icon bundles for public directory cities.
// Private submissions and visitors' searches never reach an icon provider.
const bundles=new Map()
const hostname=s=>s.lead?.site?new URL(s.lead.site).hostname.replace(/^www\./,''):''
export function companyIcon(s,mark,group){
 const site=s.lead?.site,city=s.city
 if((!site&&!group)||!['Hyderabad','Bengaluru','Chennai','Pune'].includes(city))return mark
 if(!bundles.has(city))bundles.set(city,fetch('/assets/icons-'+city.toLowerCase()+'.json',{credentials:'omit'})
  .then(r=>r.ok?r.json():{}).catch(()=>({})))
 bundles.get(city).then(({icons={},dark=[]})=>{
  if(!mark.isConnected)return
  const chosen=group?group.find(item=>Object.hasOwn(icons,hostname(item))):s
  if(!chosen)return
  const host=hostname(chosen)
  if(!Object.hasOwn(icons,host))return
  const image=new Image()
  image.alt='';image.decoding='async'
  if(dark.includes(host))image.className='light-symbol'
  image.onload=()=>{
   if(group)mark.title+=' · Includes '+chosen.name
   mark.replaceChildren(image)
   mark.classList.add('has-company-icon')
  }
  image.src='data:image/png;base64,'+icons[host]
 })
 return mark
}
let employerIcons
export function indexedIcon(company,mark){
 employerIcons??=fetch('/assets/icons-employers.json',{credentials:'omit'}).then(r=>r.ok?r.json():{}).catch(()=>({}))
 employerIcons.then(({icons={},dark=[]})=>{
  if(!Object.hasOwn(icons,company))return
  const img=new Image()
  img.alt='';img.decoding='async'
  if(dark.includes(company))img.className='light-symbol'
  img.onload=()=>{mark.replaceChildren(img);mark.classList.add('has-company-icon')}
  img.src='data:image/png;base64,'+icons[company]
 })
 return mark
}
