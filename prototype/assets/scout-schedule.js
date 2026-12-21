// Render sanitized schedule metadata. The scheduler never receives messages,
// optional answers, projects, model credentials or browser storage.
const el=(tag,cls,text)=>{
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(text!=null)node.textContent=text
 return node
}
const time=stamp=>new Date(stamp).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const labels={jobs:'Job matches',referrals:'Referral matches'}
export const frequency={1:'Every hour',6:'Every 6 hours',24:'Daily'}

// A list from the map is fixed for review. In Access the original select still
// chooses one city or the explicit "All cities" option. More places are additive.
export function scheduleScope(form,settings,locations,locked,payload,label){
 const {city,hours,confirm}=form.elements
 const saved=settings?.cities??(settings?.city?[settings.city]:[])
 let places=[...(locked||saved)]
 const field=city.parentElement
 const extra=el('div','scope-choices'),chips=el('div','scope-chips')
 const title=el('span','scope-title','Cities in this check')
 const addLabel=el('label','scope-more','Add another city')
 const add=el('select')
 add.setAttribute('aria-label','Add another city')
 addLabel.append(add)
 const help=el('p','scope-hint')
 const warning=el('p','schedule-change-warning')
 warning.setAttribute('role','status')
 extra.append(title,chips,addLabel,help)
 field.after(extra)
 confirm.parentElement.before(warning)
 const submit=form.querySelector('[type=submit]')
 const same=()=>saved.length===places.length&&saved.every(name=>places.includes(name))
 const refresh=()=>{
  confirm.checked=false
  if(places.length>1)payload.cities=[...places]
  else delete payload.cities
  const multiple=places.length>1
  field.hidden=multiple
  city.disabled=!!locked||multiple
  const first=places[0]||''
  if(first&&![...city.options].some(opt=>opt.value===first)){
   const expired=new Option(first+' · Unavailable',first)
   expired.disabled=true
   city.append(expired)
  }
  city.value=first
  title.hidden=chips.hidden=!multiple
  chips.replaceChildren()
  if(multiple)for(const name of places){
   const token=el('span','scope-chip',name)
   if(!locked){
    const remove=el('button','','×')
    remove.type='button'
    remove.setAttribute('aria-label','Remove '+name+' from schedule')
    remove.onclick=()=>{
     places=places.filter(p=>p!==name)
     refresh()
     if(places.length===1)city.focus()
     else chips.querySelector('button')?.focus()
    }
    token.append(remove)
   }
   chips.append(token)
  }
  const choices=locations.filter(place=>!places.includes(place))
  add.replaceChildren(new Option('Choose a city',''),...choices.map(place=>new Option(place,place)))
  add.disabled=addLabel.hidden=!!locked||!places.length||places.length>=5||!choices.length
  const missing=places.filter(name=>!locations.includes(name))
  const replace=settings&&!same()
  help.textContent=missing.length?'No eligible index for '+missing.join(', ')+'. Choose a different location.':
   locked?'':places.length?(places.length===5?'Five cities selected. Remove a city to choose another.':'Choose up to five cities for this schedule.'):'All current and future indexed cities will be included.'
  help.hidden=!help.textContent
  extra.hidden=!multiple&&addLabel.hidden&&help.hidden
  warning.hidden=!replace
  warning.textContent=replace?'This replaces your '+label+' schedule for '+(saved.join(', ')||'all cities')+' and clears its alerts and history.':''
  submit.disabled=!!missing.length||!!settings&&!settings.paused&&!replace&&settings.hours===Number(hours.value)
 }
 city.onchange=()=>{places=city.value?[city.value]:[];refresh()}
 hours.onchange=refresh
 add.onchange=()=>{
  if(!add.value||places.length>=5||places.includes(add.value))return
  places.push(add.value)
  refresh()
  if(add.disabled)hours.focus()
 }
 refresh()
}

function activity(schedule,label){
 const group=el('details','scout-log')
 const latest=schedule.runs[0]
 const status=latest.indexed===0?'No indexed roles':latest.matched+' matched · '+latest.added+' new'
 group.append(el('summary','',time(latest.at)+' · '+status))
 if(latest.newest)group.append(el('small','',latest.indexed+' indexed · Latest source check '+time(latest.newest)))
 if(latest.cities?.length>1){
  const breakdown=el('div','scope-report')
  for(const place of latest.cities){
   const row=el('div','scope-result')
   row.append(el('span','',place.city),el('span','',place.indexed?place.matched+' matched · '+place.added+' new':'No indexed roles'))
   breakdown.append(row)
  }
  group.append(breakdown)
 }
 const rows=el('ol','')
 rows.setAttribute('aria-label',label+' recent checks')
 for(const run of schedule.runs){
  const row=el('li','')
  row.append(el('time','',time(run.at)),el('span','',run.indexed===0?'No index':run.added+' new of '+run.matched),el('span','',run.ms+' ms'))
  rows.append(row)
 }
 group.append(rows,el('small','','Up to 8 checks · Server time · 0 model tokens'))
 return group
}

export function scheduleStrip({schedules,enabled,onChange}){
 const strip=el('section','scout-schedules')
 strip.setAttribute('aria-label','Scheduled checks')
 const heading=el('div','schedule-title')
 heading.append(el('span','flow-symbol fs-clock'),el('h3','','Scheduled checks'))
 strip.append(heading,el('p','schedule-explainer','Get private alerts while the local server runs, even with this tab closed. No messages or applications are sent.'))
 const grid=el('div','schedule-grid')
 for(const [key,label] of Object.entries(labels)){
  const current=schedules[key],allowed=enabled[key]
  const card=el('div','schedule-card')
  card.dataset.schedule=key
  const name=el('div','schedule-name')
  const status=!current?'Off':current.paused?'Paused':!current.active?'Suspended':'Active'
  const flag=el('span','schedule-state',status)
  flag.dataset.active=String(!!current?.active)
  name.append(el('strong','',label),flag)
  const actions=el('div','schedule-buttons')
  function action(text,op){
   const control=el('button','',text)
   control.type='button'
   control.dataset.scheduleAction=op
   control.setAttribute('aria-label',text+' '+label.toLowerCase())
   control.onclick=()=>onChange(key,op,control)
   actions.append(control)
  }
  card.append(name)
  if(current){
   const overdue=Date.parse(current.next)<=Date.now()
   const when=current.active?(overdue?'Check due':'Next '+time(current.next)):current.paused?'Paused by you':'Waiting for tool access'
   card.append(el('p','',frequency[current.hours]+' · '+(current.city||'All cities')),el('small','',when))
   if(current.runs.length)card.append(activity(current,label))
   if(allowed)action('Edit','edit')
   if(!current.paused||allowed)action(current.paused?'Resume':'Pause','pause')
   action('Remove','remove')
  }else{
   card.append(el('p','',!allowed?'Enable this tool and resume matching to set a schedule.':key==='jobs'?'Track jobs that fit your skill and experience.':'Track new offers that also match your keyword.'))
   if(allowed)action('Schedule','edit')
  }
  if(actions.childElementCount)card.append(actions)
  grid.append(card)
 }
 strip.append(grid)
 return strip
}

export function alertBar(alerts,open){
 const bar=el('div','scout-alerts')
 const jobs=alerts.filter(x=>x.tool==='jobs').length,offers=alerts.length-jobs
 const count=(n,kind)=>n?n+' '+kind+(n===1?'':'s'):''
 const summary=el('div','')
 summary.setAttribute('role','status')
 summary.append(el('strong','','New matches'),el('span','',[count(jobs,'job'),count(offers,'referral')].filter(Boolean).join(' · ')))
 const review=el('button','','View alerts')
 review.type='button'
 review.onclick=open
 review.append(el('span','flow-symbol fs-arrow'))
 bar.append(el('span','flow-symbol fs-clock'),summary,review)
 return bar
}
