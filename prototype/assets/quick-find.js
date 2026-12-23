import {routeDeskQuery} from './referral-agents.js'

function el(tag,cls,copy){
 const item=document.createElement(tag)
 item.className=cls
 if(copy!=null)item.textContent=copy
 return item
}
function icon(name){
 const mark=el('span','qc-icon qc-'+name)
 mark.setAttribute('aria-hidden','true')
 return mark
}
const count=n=>n+(n===1?' role':' roles')
const mac=/Mac|iPhone|iPad/.test(navigator.platform)
const shortcut=mac?'⌘ K':'Ctrl K'
document.addEventListener('keydown',event=>{
 if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||event.shiftKey||!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='k')return
 const launch=document.querySelector('.desk-search .qc-launch')
 if(!launch?.getClientRects().length||document.querySelector('dialog[open]'))return
 event.preventDefault()
 launch.click()
})

// The picker works on the same public index and owner-scoped counts as Scout.
// Launches use existing read-only routes. Never execute arbitrary typed text.
export function quickFind({search,query,index,lookup,dictionary={},pending,replies,alerts,picks,rankingOn,signedIn,submit}){
 const launch=el('button','qc-launch')
 launch.type='button'
 launch.title='Find commands · '+shortcut
 launch.setAttribute('aria-label','Find workspace commands · '+shortcut)
 launch.setAttribute('aria-haspopup','dialog')
 launch.setAttribute('aria-keyshortcuts','Control+k Meta+k')
 launch.append(el('kbd','',shortcut))
 query.after(launch)
 launch.onclick=()=>{
  if(document.querySelector('dialog[open]'))return
  const panel=el('dialog','')
  panel.id='quick-find'
  panel.setAttribute('aria-label','Workspace commands')
  panel.innerHTML=`<div class="qc-input"><input role="combobox" aria-label="Find a city, skill or command" aria-controls="qc-items" aria-expanded="true" aria-autocomplete="list" autocomplete="off" spellcheck="false" maxlength="120" placeholder="Search cities, skills or commands" autofocus><button aria-label="Esc · Close commands">Esc</button></div>
   <div class="qc-kinds" role="group" aria-label="Filter commands"></div>
   <div class="qc-grid"><div id="qc-items" role="listbox" aria-label="Available commands"></div><div class="qc-preview"></div></div>
   <div class="qc-footer"><span class="qc-local">Local search</span><span class="qc-help">↑ ↓ Navigate</span><span class="qc-help">↵ Open</span><span role="status"></span></div>`
  const field=panel.querySelector('input'),preview=panel.querySelector('.qc-preview')
  const list=panel.querySelector('#qc-items'),kinds=panel.querySelector('.qc-kinds')
  const status=panel.querySelector('[role=status]')
  field.before(icon('spark'))
  const trigger=action=>{
   if(!panel.open)return
   panel.close()
   if(launch.isConnected)action()
  }
  panel.querySelector('button').onclick=()=>panel.close()
  panel.addEventListener('close',()=>panel.remove(),{once:true})
  const leave=()=>panel.close()
  window.addEventListener('hashchange',leave,{once:true})
  panel.addEventListener('close',()=>window.removeEventListener('hashchange',leave),{once:true})
  const actions=[]
  const navigate=(label,category,glyph,badge,detail,action,keywords='',rows=null)=>{
   actions.push({label,category,glyph,badge,detail,action,rows,terms:[label,category,keywords].join(' ').toLowerCase()})
  }
  const follow=command=>()=>submit(command)
  const tab=name=>()=>{
   const view=search.closest('.scout-studio')?.querySelector(`.scout-switch [data-view="${name}"]`)
   view?.click()
   view?.focus({preventScroll:true})
   view?.scrollIntoView({block:'center'})
  }
  if(signedIn){
   navigate('Review approvals','Inbox','people',String(pending),'Inspect introductions and evidence before you decide. Opening the inbox sends nothing.',follow('Pending approvals'),'requests pending review')
   if(replies)navigate('Review questions','Inbox','people',String(replies),'Check requests for technical evidence.',follow('Review questions'),'interview')
  }
  if(rankingOn)navigate('My job picks','Agent','work',count(picks),'Check recommendations based on your enabled skills and experience.',follow('My job picks'),'jobs matching opportunities')
  navigate('Explore the map','Cities','map',count(index.length),'Open the current job index on the workspace map.',follow('Map all roles'),'locations places jobs',index)
  if(signedIn)navigate('Scout alerts','Agent','spark',String(alerts),'Read new matches from the schedules you enabled.',follow('My alerts'),'notifications')
  navigate('Inspect scout runs','Agent','runs','Runs','Compare processing time and result counts across checks saved in this tab.',tab('runs'),'history latency activity')
  navigate('Skills and evidence','Agent','skills','Skills','Inspect the skills and evidence your personal agent can use.',tab('skills'),'projects resume profile')
  navigate('Permissions and schedules','Agent','access','Access','Review access to matches, drafts and scheduled checks. Changes require a separate action.',tab('access'),'tools pause settings privacy monitoring')
  if(signedIn){
   navigate('My shared answers','Inbox','people','Review','See which requests received a screening answer. Withdrawal needs confirmation.',follow('My shared answers'),'privacy disclosures shared notes withdraw')
   navigate('Private conversations','Inbox','people','Chats','Read conversations that both participants approved.',follow('My chats'),'messages introductions')
   navigate('Application progress','Inbox','work','Outcomes','Check the outcomes you have recorded for referrals.',follow('My progress'),'interviews applied')
  }
  const cities=new Map()
  for(const role of index){
   if(!cities.has(role.city))cities.set(role.city,[])
   cities.get(role.city).push(role)
  }
  if(cities.size>1){
   const pair=[...cities].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])).slice(0,2).map(([name])=>name)
   const request='Compare '+pair.join(' and ')
   if(request.length<=120&&routeDeskQuery(request)?.watch?.cities?.length===2)
    navigate('Compare cities','Cities','map','Map','Start with '+pair.join(' and ')+'. Add or remove cities and review matches before scheduling a watch.',follow(request),'compare locations markets')
  }
  for(const [city,rows] of [...cities].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]))){
   const cmd='Map '+city
   const intent=routeDeskQuery(cmd)
   if(!intent?.terms?.length||lookup(intent.terms).length!==rows.length)continue
   navigate(city,'Cities','pin',count(rows.length),'View indexed openings on the map. City markers show approximate locations.',follow(cmd),'map roles jobs',rows)
   if(rankingOn&&routeDeskQuery('Watch jobs in '+city)?.watch)
    navigate('Watch jobs in '+city,'Cities','clock','Preview','Review a city watch on the map. It starts only after you choose a schedule and confirm.',follow('Watch jobs in '+city),'monitor alerts schedule',rows)
  }
  const skills=[...new Set(index.flatMap(r=>r.skills))].map(skill=>{
   const intent=routeDeskQuery(skill+' roles')
   if(intent?.filter!=='roles')return null
   return {skill,rows:lookup(intent.terms)}
  }).filter(s=>s&&s.rows.length).sort((a,b)=>b.rows.length-a.rows.length||a.skill.localeCompare(b.skill))
  const aliases=new Map()
  for(const [label,skill] of Object.entries(dictionary)){
   if(!aliases.has(skill))aliases.set(skill,[])
   aliases.get(skill).push(label)
  }
  for(const {skill,rows} of skills){
   const keywords=['jobs','technology',...(aliases.get(skill)||[])].join(' ')
   navigate(skill+' roles','Skills','skills',count(rows.length),'Find current listings that mention this skill. Check requirements on the employer page.',follow(skill+' roles'),keywords,rows)
  }
  let kind='All',selection=-1,results=[]
  for(const name of ['All','Cities','Skills','Agent','Inbox']){
   if(name!=='All'&&!actions.some(a=>a.category===name))continue
   const b=el('button','',name)
   b.onclick=()=>{kind=name;render();field.focus({preventScroll:true})}
   kinds.append(b)
  }
  function mark(n,scroll=true){
   if(!results.length)return
   list.children[selection]?.setAttribute('aria-selected','false')
   selection=(n+results.length)%results.length
   const option=list.children[selection],match=results[selection]
   option.setAttribute('aria-selected','true')
   field.setAttribute('aria-activedescendant',option.id)
   if(scroll)option.scrollIntoView({block:'nearest'})
   preview.replaceChildren(icon(match.glyph),el('span','qc-kicker',match.category),el('h3','',match.label),el('p','',match.detail))
   if(match.rows?.length){
    const groups=new Map()
    for(const {company} of match.rows)groups.set(company,(groups.get(company)||0)+1)
    const top=[...groups].sort((a,b)=>b[1]-a[1]).slice(0,3)
    const chart=el('div','qc-chart')
    chart.append(el('span','qc-kicker','By employer'))
    for(const [name,total] of top){
     const line=el('div','qc-line'),bar=el('i','')
     bar.style.setProperty('--portion',100*total/top[0][1]+'%')
     line.append(el('span','',name),el('b','',total),bar)
     chart.append(line)
    }
    preview.append(chart)
   }else preview.append(el('div','qc-note','Opens in Workspace'))
  }
  function render(){
   for(const b of kinds.children)b.setAttribute('aria-pressed',String(kind===b.textContent))
   const terms=field.value.trim().toLowerCase().split(/\s+/)
   results=actions.filter(a=>(kind==='All'||kind===a.category)&&terms.every(term=>a.terms.includes(term)))
   status.textContent=results.length+(results.length===1?' command':' commands')
   list.replaceChildren()
   list.scrollTop=0
   selection=-1
   field.removeAttribute('aria-activedescendant')
   panel.classList.toggle('qc-empty',!results.length)
   if(!results.length){
    preview.replaceChildren()
    status.textContent='No matches. Try another keyword or category.'
    return
   }
   results.forEach((a,i)=>{
    const option=el('div','qc-option')
    option.id='qc-item-'+i
    option.setAttribute('role','option')
    option.setAttribute('aria-selected','false')
    option.append(icon(a.glyph),el('span','qc-label',a.label),el('span','qc-count',a.badge),icon('open'))
    option.onclick=()=>trigger(a.action)
    option.onpointermove=event=>{if(event.pointerType==='mouse'&&selection!==i)mark(i,false)}
    option.onmousedown=event=>event.preventDefault()
    list.append(option)
   })
   mark(0,false)
  }
  field.oninput=render
  field.onkeydown=event=>{
   if(event.isComposing||!results.length)return
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault()
    mark(selection+(event.key==='ArrowDown'?1:-1))
   }else if(event.key==='Enter'){
    event.preventDefault()
    trigger(results[selection].action)
   }
  }
  render()
  document.body.append(panel)
  panel.showModal()
 }
}
