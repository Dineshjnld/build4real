// Counts and previews use the same snapshot as the agent. This module only
// renders and navigates. Permission and confirmation stay in Workspace.
function element(tag,cls,text){
 const item=document.createElement(tag)
 item.className=cls
 if(text!=null)item.textContent=text
 return item
}
function button(title,cls,action){
 const item=element('button',cls,title)
 item.type='button'
 item.onclick=action
 return item
}
const quantity=(n,label)=>n+' '+label+(n===1?'':'s')
export function comparison({dialog,sets,points,nation,names,watch,rankingOn,referralsOn,inspect,resume,draw,watchPanel}){
 const controls=dialog.querySelector('.desk-map-controls')
 const tools=element('div','compare-tools')
 const total=dialog.querySelector('#desk-map-total')
 const list=dialog.querySelector('#desk-map-list'),monitor=dialog.querySelector('#desk-map-watch')
 const heading=dialog.querySelector('#desk-map-title')
 const title=heading.textContent
 const catalog=new Map()
 for(const role of sets.roles){
  if(!catalog.has(role.city))catalog.set(role.city,{city:role.city,companies:new Set(),roles:0,picks:0,referrals:0,point:points[role.city]})
  const location=catalog.get(role.city)
  location.roles++
  location.companies.add(role.company)
 }
 for(const mode of ['picks','referrals'])for(const role of sets[mode]){
  const place=catalog.get(role.city)
  if(place)place[mode]++
 }
 const order=[...catalog.values()].sort((a,b)=>b.roles-a.roles||a.city.localeCompare(b.city))
 const max=5
 let selected=watch?.cities?[...watch.cities]:[],previous=null,tool=watch?.tool||'jobs'
 const toggle=button('Compare cities','compare-open',()=>{
  if(!previous)previous={kind:dialog.querySelector('#desk-map-mode').value,region:dialog.querySelector('#desk-map-country').value,city:dialog.querySelector('#desk-map-city').value,offset:list.scrollTop}
  if(!selected.length){
   const available=order.filter(place=>!previous.region||nation(place.city)===previous.region)
   const first=previous.city||available[0]?.city
   selected=[...new Set([first,...available.map(place=>place.city)].filter(place=>catalog.has(place)))].slice(0,2)
   if(!selected.length)selected=order.slice(0,2).map(place=>place.city)
  }
  render()
  dialog.scrollTop=0
  back.focus({preventScroll:true})
 })
 toggle.hidden=catalog.size<2
 controls.append(toggle)
 const back=button('Back to filters','compare-back',()=>{
  const state=previous
  stop()
  previous=null
  selected=[]
  toggle.textContent='Compare cities'
  resume(state)
  toggle.focus({preventScroll:true})
 })
 const add=element('select','compare-add')
 add.setAttribute('aria-label','Add city to comparison')
 const chips=element('div','compare-chips')
 tools.append(back,chips,add)
 tools.hidden=true
 controls.after(tools)
 add.onchange=()=>{
  if(!catalog.has(add.value)||selected.includes(add.value)||selected.length>=max)return
  selected.push(add.value)
  render()
  if(add.disabled)chips.lastChild.focus()
 }
 function stop(){
  list.before(monitor)
  tools.hidden=true
  controls.hidden=false
  dialog.classList.remove('comparing')
  heading.textContent=title
  list.classList.remove('comparison-list')
 }
 function openPlace(city,mode='roles'){
  stop()
  toggle.textContent='Back to comparison'
  inspect(city,mode)
  dialog.scrollTop=0
  toggle.focus({preventScroll:true})
 }
 function render(){
  tool=monitor.querySelector('[aria-pressed=true][data-tool]')?.dataset.tool||tool
  tools.hidden=false
  controls.hidden=true
  heading.textContent='Compare cities'
  dialog.classList.add('comparing')
  chips.replaceChildren()
  const locations=selected.map(name=>catalog.get(name)).filter(Boolean)
  for(const {city} of locations){
   const chip=button(city,'compare-chip',()=>{
    if(selected.length===1)return
    selected=selected.filter(name=>name!==city)
    render()
    add.focus({preventScroll:true})
   })
   chip.disabled=locations.length===1
   chip.setAttribute('aria-label',chip.disabled?city:'Remove '+city+' from comparison')
   chips.append(chip)
  }
  const choices=order.filter(p=>!selected.includes(p.city)).sort((a,b)=>a.city.localeCompare(b.city))
  add.disabled=locations.length>=max||choices.length===0
  add.replaceChildren(new Option(locations.length>=max?'5 cities selected':choices.length?'Add city':'All cities selected',''),
    ...choices.map(p=>new Option(p.city+(names[nation(p.city)]?' · '+names[nation(p.city)].name:''),p.city)))
  const sum=locations.reduce((acc,p)=>acc+p.roles,0)
  const peak=Math.max(1,...locations.map(p=>p.roles))
  total.textContent=quantity(sum,'indexed job')+' · '+locations.length+(locations.length===1?' city':' cities')
  list.classList.add('comparison-list')
  list.replaceChildren()
  const best=Math.max(...locations.map(p=>p.picks))
  const leaders=locations.filter(p=>p.picks===best)
  const summary=!rankingOn?'Enable job matching to compare your personal picks.':!best?'No current picks fit your enabled skills and experience here.':
    leaders.length===1?leaders[0].city+' has '+quantity(best,'job pick')+(locations.length>1?', the most in this comparison.':'.'):
    leaders.map(p=>p.city).join(' · ')+' tie at '+quantity(best,'job pick')+' each.'
  const insight=element('div','compare-insight',summary)
  list.append(insight)
  for(const place of locations){
   const row=element('div','compare-row'),name=element('div','compare-place')
   const role=button(place.city,'compare-place-name',()=>openPlace(place.city))
   role.setAttribute('aria-label','Open indexed jobs in '+place.city)
   name.append(role,element('span','',quantity(place.roles,'job')))
   const bar=element('div','compare-bar')
   bar.style.setProperty('--role-width',100*place.roles/peak+'%')
   bar.style.setProperty('--pick-width',100*place.picks/peak+'%')
   bar.setAttribute('aria-hidden','true')
   const links=element('div','compare-links')
   links.append(element('span','',quantity(place.companies.size,'employer')))
   for(const [mode,label,enabled] of [['picks','pick',rankingOn],['referrals','referral',referralsOn]]){
    if(!enabled)continue
    const amount=place[mode],text=quantity(amount,label)
    const link=amount?button(text,'compare-count',()=>openPlace(place.city,mode)):element('span','',text)
    if(amount){
     link.setAttribute('aria-label',text+' in '+place.city)
     link.dataset.mode=mode
    }
    links.append(link)
   }
   row.append(name,bar,links)
   list.append(row)
  }
  list.scrollTop=0
  list.after(monitor)
  monitor.replaceChildren()
  monitor.hidden=!watchPanel||!locations.length
  if(!monitor.hidden)watchPanel(monitor,[...selected],tool)
  draw(locations.filter(p=>p.point).map(p=>({city:p.city,point:p.point,count:p.roles})),city=>openPlace(city),locations.filter(p=>!p.point).length)
 }
 return {
  start(){if(watch?.cities)toggle.click()},
  destroy(){stop();tools.remove();toggle.remove()}
 }
}
