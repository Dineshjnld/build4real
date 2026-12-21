import {readResume} from './resume-reader.js'
export const sourceNames=Object.freeze({project:'Project note',resume:'Résumé excerpt',github:'GitHub project'})
const $=id=>document.getElementById(id)
const info='This project changed or is unavailable. Refresh your workspace.'
export async function skillDetails(revision,record,purpose){
 const r=await fetch('/api/skills/'+encodeURIComponent(record)+'?purpose='+purpose,{
  credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000)
 })
 if(!r.ok)throw Error(info)
 const details=await r.json()
 if(!revision||details.revision!==revision)throw Error(info)
 return details
}

// Only the selected line is copied to the named project field. The file
// and candidate lines never enter a request, storage or analytics.
export function excerpts(text){
 if(!text||text.includes('\0'))return []
 return [...new Set(text.split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim())
  .filter(s=>s.length>=12&&s.length<=500&&!/@|https?:\/\/|\+?\d[\d ()-]{8,}\d/.test(s)))].slice(0,80)
}

function sourcePicker({node,button,m,form,choices}){
 const fields=form.elements
 const resume=node('div',null,'skill-import'),github=node('div',null,'skill-import')
 const upload=node('input'),choice=node('select'),fileStatus=node('small')
 upload.type='file'
 upload.accept='.txt,.md,.pdf,text/plain,text/markdown,application/pdf'
 upload.setAttribute('aria-label','Choose a local résumé')
 choice.setAttribute('aria-label','Résumé excerpt')
 choice.hidden=true
 fileStatus.setAttribute('role','status')
 const hint='Read a text PDF (up to 4 MB, 10 pages) or TXT / Markdown (256 KB) on this device. Only the excerpt you approve is saved.'
 fileStatus.textContent=hint
 resume.append(fileStatus,upload,choice)
 let reading
 const reset=()=>{
  reading?.abort()
  choice.replaceChildren(new Option('Choose a line to review',''))
  choice.hidden=true
 }
 $('editor').addEventListener('close',reset,{once:true})
 upload.onchange=async()=>{
  const file=upload.files?.[0]
  reset()
  if(!file){fileStatus.textContent=hint;return}
  fileStatus.textContent='Reading text on this device…'
  reading=new AbortController()
  const {signal}=reading
  let lines
  try{
   lines=excerpts(await readResume(file,signal))
  }catch{
   if(!signal.aborted)fileStatus.textContent='Could not read this file. Choose a small, unlocked text PDF, TXT or Markdown file, or type a summary below.'
   return
  }
  if(signal.aborted||!resume.isConnected||file!==upload.files?.[0]||resume.hidden)return
  fileStatus.textContent=lines.length?'Review one line. Remove names and identifying details before saving.':'No suitable lines. Paste a short project summary below.'
  for(const line of lines)choice.append(new Option(line,line))
  choice.hidden=!lines.length
 }
 const amend=()=>{
  fields.confirm.checked=false
  fields.project.focus()
 }
 choice.onchange=()=>{
  if(!choice.value)return
  fields.project.value=choice.value
  amend()
  reset();upload.value='';fileStatus.textContent='Excerpt ready for review. The local selection has been cleared.'
 }
 const permission=node('label',' Send this public owner/repository name to GitHub for a metadata check.')
 const allow=node('input')
 allow.type='checkbox'
 permission.prepend(allow)
 const message=node('small')
 message.setAttribute('role','status')
 const lookup=button('Check repository',async()=>{
  const reference=fields.repository.value.trim()
  if(!reference||!allow.checked)return
  lookup.disabled=true
  message.textContent='Checking public repository…'
  try{
   const r=await fetch('/api/skills/repository',{method:'POST',credentials:'same-origin',redirect:'error',
    signal:AbortSignal.timeout(9000),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({confirm:true,revision:m.revision,repository:reference})})
   const result=await r.json()
   if(!github.isConnected||github.hidden||reference!==fields.repository.value.trim()||!allow.checked)return
   if(!r.ok){message.textContent=result.error||'Repository unavailable.';return}
   const suggested=choices.find(s=>s.toLowerCase()===result.language?.toLowerCase())
   if(suggested&&!fields.skill.value&&!fields.skill.disabled)fields.skill.value=suggested
   fields.confirm.checked=false
   message.textContent=[result.repository,result.language||'No primary language',result.archived?'Archived':'',result.fork?'Fork':''].filter(Boolean).join(' · ')+'. This check does not verify authorship.'
  }catch{if(github.isConnected)message.textContent='Preview unavailable. You can still save a self-reported project.'}
  finally{allow.checked=false;lookup.disabled=true}
 })
 lookup.disabled=true
 const invalidate=()=>{message.textContent='';allow.checked=false;lookup.disabled=true}
 fields.repository.oninput=invalidate
 allow.onchange=()=>{lookup.disabled=!allow.checked||!fields.repository.value.trim()}
 github.append(node('small','Use owner/repository or a public GitHub URL. Only the reference is saved privately. Never paste a token.'),fields.repository.parentElement,permission,lookup,message)
 fields.source.parentElement.after(resume,github)
 const scope=()=>{
  resume.hidden=fields.source.value!=='resume'
  github.hidden=fields.source.value!=='github'
  fields.repository.required=!github.hidden
  fields.repository.disabled=github.hidden
  fileStatus.textContent=hint
  upload.value='';reset();invalidate()
 }
 fields.source.onchange=scope
 scope()
}

// Count each neighbouring skill once per indexed role. A co-occurrence is
// never a claim about the member's proficiency or an eligibility constraint.
export function relatedSkills(jobs,skill){
 const counts=new Map()
 for(const {r} of jobs){
  for(const name of new Set(r.skills)){
   if(name.toLowerCase()!==skill.toLowerCase())counts.set(name,(counts.get(name)||0)+1)
  }
 }
 return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,3)
}
export function skillPanel({m,skills,threads,picks,matches,rankingOn,referralsOn,questions,form,button,node,consent,refYears,settings,setup,signedIn}){
 const library=node('section',null,'skill-library')
 library.setAttribute('aria-label','Skills and evidence')
 const list=node('div',null,'skill-list'),detail=node('section',null,'skill-inspector')
 detail.setAttribute('aria-label','Skill details')
 const top=node('div',null,'skill-head'),caption=node('div')
 caption.append(node('h3','Skills & evidence'),node('p',m?'One project per skill. You approve every disclosure.':'Match roles with your projects and experience.'))
 const notice=node('small',null,'skill-status')
 notice.setAttribute('role','status')
 const entries=m?[{skill:m.skill,years:m.years,topics:m.topics,source:'project',enabled:true},...(m.skills||[])]:[]
 const available=skills.filter(skill=>!entries.some(e=>e.skill.toLowerCase()===skill.toLowerCase()))
 const add=button(m?'Add skill':signedIn?'Set up preferences':'Create profile to add skills',m?e=>edit(e.currentTarget):setup,true)
 add.className='primary skill-add'
 if(m)add.prepend(node('span',null,'flow-symbol fs-plus'))
 if(entries.length>=9||m&&!available.length){add.disabled=true;notice.textContent='Remove a skill before adding another.'}
 top.append(caption,add)
 list.append(top,notice)
 library.append(list,detail)
 const controls=[]
 const restore=skill=>{
  const root=$('content').querySelector('.skill-library')
  const next=[...root.querySelectorAll('[data-skill]')].find(b=>b.dataset.skill===skill)
  if(next)next.click()
  const el=next||root.querySelector('.skill-add')
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest'})
 }
 async function edit(trigger,entry,preset=''){
  let data={}
  if(entry){
   trigger.disabled=true
   try{data=await skillDetails(m.revision,entry.record,'edit')}
   catch{notice.textContent=info;return}
   finally{trigger.disabled=false}
   if(!trigger.isConnected||$('editor').open)return
  }
  const used=entry&&threads.some(t=>!t.provider&&t.record===entry.record)
  const choices=entry?[entry.skill]:available
  form(entry?'Edit '+entry.skill:'Add a skill','Use fictional details. Match jobs and referrals using this skill and its own experience. Existing schedules will check again.',[
   ['skill','Skill','select',0,choices],['years','Years using this skill','number',80,entry?.years||0],
   ['source','Evidence source','select',0,Object.keys(sourceNames)],
   ['repository','Public repository','text',165,data.repository||''],
   ['project','What did you build?','area',500,data.project||''],
   ...Object.entries(questions).map(([topic,label])=>[topic,label,'text',400,data.notes?.[topic]||'']),
   consent(used?'Replace the project and withdraw its previous disclosures.':'Save this project privately and use it for matching.')
  ],{op:'save_skill',revision:m.revision,record:entry?.record},entry?'Save changes':'Save skill',()=>restore(selected))
  const f=$('fields'),fields=f.elements
  let selected=entry?.skill||preset
  fields.skill.value=selected
  fields.skill.disabled=!!entry
  fields.skill.onchange=()=>{selected=fields.skill.value}
  fields.source.options[0].remove()
  for(const opt of fields.source.options)opt.textContent=sourceNames[opt.value]
  fields.source.value=entry?.source||'project'
  fields.project.onchange=()=>{fields.project.value=fields.project.value.replace(/\s+/g,' ').trim()}
  const notes=node('details',null,'evidence-editor')
  notes.append(node('summary','Private project notes (optional)'),node('p','Only an exact note for this skill can answer a question. Leave unknowns blank.'))
  fields.project.parentElement.after(notes)
  for(const topic of Object.keys(questions))notes.append(fields[topic].parentElement)
  if(used)fields.confirm.parentElement.before(node('p','Saving withdraws this project and its answers from existing requests. Pending introductions must be closed before starting again. Approved chat stays available.','schedule-change-warning'))
  sourcePicker({node,button,m,form:f,choices})
  for(const el of f.querySelectorAll('input,textarea,select')){
   if(el!==fields.confirm)el.addEventListener('input',()=>{fields.confirm.checked=false})
  }
 }
 function modify(entry,remove){
  const action=remove?'Remove':entry.enabled?'Pause':'Resume'
  const text=remove?'Delete this project, its source and notes. Previous disclosures are withdrawn. You keep approved chats. Existing readers may have seen your answers.':
   entry.enabled?'Stop new matches and drafts for this skill. Keep existing disclosures and chats.':'Use this project with your enabled tools. Global pause still applies.'
  form(action+' '+entry.skill+'?',text,[consent(action+' this skill.')],{op:remove?'delete_skill':'toggle_skill',
   revision:m.revision,record:entry.record,...(remove?{}:{enabled:!entry.enabled})},action+' skill',()=>restore(entry.skill))
 }
 const jobs=e=>picks.filter(p=>p.skills.includes(e.skill))
 const offers=e=>matches.filter(o=>o.skill===e.skill)
 const adjacent=node('section',null,'skill-companions')
 function companions(entry){
  const related=jobs(entry)
  adjacent.replaceChildren()
  const names=relatedSkills(related,entry.skill)
  adjacent.hidden=!names.length
  if(!names.length)return
  const caption=node('div',null,'skill-title')
  caption.append(node('span',null,'flow-symbol fs-runs'),node('strong','Listed with '+entry.skill))
  adjacent.append(caption,node('p','Across '+related.length+' job '+(related.length===1?'pick':'picks')+'. Add a skill only if you have experience with it.'))
  for(const [name,count] of names){
   const line=node('div',null,'skill-frequency'),meter=node('meter')
   meter.min=0;meter.max=related.length;meter.value=count
   meter.setAttribute('aria-label',name+' frequency')
   line.append(node('span',name),meter,node('b',count+' / '+related.length))
   if(available.includes(name)&&entries.length<9){
    const include=button('Add',e=>edit(e.currentTarget,null,name))
    include.setAttribute('aria-label','Add '+name+' project')
    line.append(include)
   }else line.append(node('small',entries.some(e=>e.skill===name)?'Saved':''))
   adjacent.append(line)
  }
 }
 function select(entry){
  controls.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skill===entry.skill)))
  companions(entry)
  detail.replaceChildren()
  const title=node('div',null,'skill-title')
  title.append(node('span',null,'flow-symbol fs-skills'),node('h3',entry.skill))
  const off=m.paused||!entry.enabled
  detail.append(title,node('small',sourceNames[entry.source]+' · '+refYears(entry.years)+' · Self-reported'))
  const stats=node('div',null,'skill-metrics')
  for(const [name,enabled,count] of [['Job picks',rankingOn,jobs(entry).length],['Referrals',referralsOn,offers(entry).length]]){
   const metric=node('div')
   metric.append(node('b',off||!enabled?'Off':String(count)),node('small',name))
   stats.append(metric)
  }
  detail.append(stats,node('strong','Screening notes'))
  const tags=node('div',null,'skill-tags')
  for(const key of Object.keys(questions)){
   const saved=entry.topics.includes(key)
   const tag=node('span',(saved?'✓ ':'')+key[0].toUpperCase()+key.slice(1))
   tag.dataset.saved=String(saved)
   tag.append(node('span',saved?' saved':' missing','sr'))
   tags.append(tag)
  }
  const help=off?'Matching is paused. Existing disclosures are unchanged.':entry.topics.length===3?
   'Your scout can preview a saved answer for each topic when drafts are enabled.':'Missing notes stay unanswered. The scout only uses notes for this skill.'
  detail.append(tags,node('p',help))
  const actions=node('div',null,'skill-actions')
  if(entry.record){
   actions.append(button('Edit project',e=>edit(e.currentTarget,entry)),button(entry.enabled?'Pause':'Resume',()=>modify(entry,false)),button('Remove',()=>modify(entry,true)))
  }else actions.append(button('Edit primary profile',settings),button('Manage notes',()=>library.parentElement.closest('.scout-studio').querySelector('.access-tab').click()))
  detail.append(actions)
  if(!off&&jobs(entry).length){
   const sample=node('details',null,'skill-matches')
   sample.append(node('summary','View '+entry.skill+' job picks'))
   for(const {r} of jobs(entry)){
    const link=node('a',r.role+' · '+r.company+' · '+r.city+' ↗')
    link.href=r.url;link.target='_blank';link.rel='noopener noreferrer'
    sample.append(link)
   }
   detail.append(sample)
  }
 }
 for(const entry of entries){
  const row=button('',()=>select(entry))
  row.className='skill-row'
  row.dataset.skill=entry.skill
  const copy=node('div')
  copy.append(node('strong',entry.skill),node('small',refYears(entry.years)+' · '+(entry.record?sourceNames[entry.source]:'Primary project')))
  const label=node('span',entry.enabled&&!m.paused?'Active':'Paused','skill-state')
  label.dataset.active=String(entry.enabled&&!m.paused)
  row.append(node('span',null,'flow-symbol fs-'+(entry.source==='github'?'skills':entry.source==='resume'?'flow':'jobs')),copy,label,node('span',null,'flow-symbol fs-note'))
  list.append(row);controls.push(row)
 }
 if(entries.length){
  list.append(adjacent)
  select(entries[0])
  if(entries.length===1&&adjacent.hidden)list.append(node('p','Add another skill to match more roles. Use a project note, a résumé excerpt or a public GitHub project.','skill-tip'))
 }else{
  detail.append(node('span',null,'flow-symbol fs-skills'),node('h3','Private by default'),node('p','Add a primary project first. Your skill library stays separate from your public builder profile.'))
 }
 return library
}
