// Public bookmarks share the existing tab-only plan with the task matcher.
const listings=new Map()
const listingKey=({kind,title,city,url})=>JSON.stringify([kind,title,city,url])
let revision,epoch=0
const launch=document.getElementById('show')
const dialog=document.getElementById('plan')
const list=document.getElementById('saved')
let taskCount=0

function text(tag,value){
 const el=document.createElement(tag)
 el.textContent=value
 return el
}

export function updatePlanCount(tasks=taskCount){
 taskCount=tasks
 const count=taskCount+listings.size
 const textCount=count>99?'99+':String(count)
 const label=`My plan (${count})`
 launch.setAttribute('aria-label','My plan '+textCount+(count>99?' ('+count+' saved)':' saved'))
 launch.title=label
 const badge=launch.querySelector('.plan-badge')
 if(badge)badge.textContent=textCount
 else{
  const span=launch.querySelector('span')
  if(span)span.textContent=label
 }
 launch.toggleAttribute('data-saved',count>0)
 launch.dataset.count=textCount
}
updatePlanCount(0)

function syncBookmarks(){
 for(const button of document.querySelectorAll('button.save-listing')){
  const saved=listings.has(button.dataset.key)
  button.setAttribute('aria-pressed',String(saved))
  button.title=saved?'Remove from My plan':'Save to My plan'
 }
 updatePlanCount()
}

export function bookmark({kind,title,detail,city,url}){
 const key=JSON.stringify([kind,title,city,url])
 const button=document.createElement('button')
 button.type='button'
 button.className='save-listing'
 button.dataset.key=key
 button.setAttribute('aria-label',`Save ${title} to My plan`)
 button.setAttribute('aria-pressed',String(listings.has(key)))
 button.title=listings.has(key)?'Remove from My plan':'Save to My plan'
 button.onclick=()=>{
  if(listings.has(key))listings.delete(key)
  else listings.set(key,{kind,title,detail,city,url})
  syncBookmarks()
 }
 return button
}

export function clearBookmarks(){
 epoch++
 revision=null
 listings.clear()
 list.replaceChildren()
 syncBookmarks()
}
window.addEventListener('b4r:clear-drafts',clearBookmarks)

export function openPlan(tasks,removeTask){
 const current=++epoch
 const controls=document.createElement('section')
 dialog.querySelector('.plan-sync')?.remove()
 controls.className='plan-sync'
 if(!document.documentElement.hasAttribute('data-public-demo')){
  const restore=text('button','Merge saved plan')
  const save=text('button','Save to profile')
  const status=text('small','Signed-in profiles can save listings and notes for the demo account lifetime. Tasks stay in this tab.')
  status.setAttribute('role','status')
  controls.append(restore,save,status)
  list.before(controls)
  async function sync(write){
   restore.disabled=save.disabled=true
   status.textContent='Checking profile…'
   const request=async payload=>{
    const response=await fetch('/api/workspace',{method:'POST',credentials:'same-origin',redirect:'error',
     headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)})
    if(!response.ok)throw Error(response.status===401?'Sign in to save listings.':response.status===409?'Plan changed. Merge saved plan before saving.':'Could not sync. Check your connection and listing sizes.')
    return response.json()
   }
   try{
    if(!revision||!write){
     const plan=await request({op:'load_plan'})
     if(current!==epoch||!dialog.open)return
     if(write&&plan.entries.length){status.textContent='A saved plan exists. Merge it before saving.';return}
     revision=plan.revision
     if(!write){
      for(const row of plan.entries){
       if(!/^(https:\/\/|#projects\/)/.test(row.url))continue
       const key=listingKey(row)
       if(!listings.has(key))listings.set(key,row)
      }
      syncBookmarks()
      draw()
      status.textContent='Merged saved listings. Existing tab entries take priority. Saving replaces the profile copy.'
      return
     }
    }
    const entries=[...listings.values()]
    if(!window.confirm('Replace your profile plan with these '+entries.length+' listings, notes and dates?'))return
    const plan=await request({op:'save_plan',confirm:true,revision,entries})
    if(current!==epoch)return
    revision=plan.revision
    status.textContent='Saved the confirmed snapshot. Save again after editing.'
   }catch(error){status.textContent=error.message}
   finally{
    restore.disabled=save.disabled=false
    if(status.textContent==='Checking profile…')status.textContent='Save cancelled.'
   }
  }
  restore.onclick=()=>sync(false)
  save.onclick=()=>sync(true)
 }
 function draw(){
  list.replaceChildren()
  const row=(record,remove)=>{
   const {kind,title,detail,url}=record
   const item=document.createElement('div')
   const heading=text(url?'a':'strong',title)
   if(url){
    heading.href=url;heading.target='_blank';heading.rel='noopener noreferrer'
    heading.append(' ↗')
   }
   const action=text('button','Remove')
   action.setAttribute('aria-label','Remove '+title+' from My plan')
   action.onclick=()=>{
    const index=[...list.children].indexOf(item)
    remove()
    draw()
    const next=list.children[Math.min(index,list.childElementCount-1)]
    next.querySelector('button,a').focus()
   }
   item.dataset.kind=kind
   item.append(heading,text('small',detail),action)
   if(kind!=='task'){
    const fields=text('fieldset','')
    fields.append(text('legend','Personal tracker · Tab copy'))
    const control=(name,label,input)=>{
     const wrap=text('label',label)
     input.value=record[name]||input.value
     input.oninput=()=>{record[name]=input.value}
     wrap.append(input)
     fields.append(wrap)
    }
    const status=document.createElement('select')
    for(const value of ['Saved','Reviewing','In progress','Waiting','Done','Closed'])
     status.add(new Option(value,value))
    control('status','Progress',status)
    const date=document.createElement('input')
    date.type='date'
    control('due','Follow up',date)
    const note=document.createElement('textarea')
    note.maxLength=500
    control('note','Notes and next action',note)
    item.append(fields)
   }
   list.append(item)
  }
  for(const [key,listing] of listings)row(listing,()=>{listings.delete(key);syncBookmarks()})
  for(const task of tasks)row({kind:'task',title:task.title,detail:task.done},()=>{
   tasks=tasks.filter(t=>t!==task)
   removeTask(task.id)
  })
  if(!list.childElementCount){
   const empty=document.createElement('section'),browse=text('a','Browse opportunities →')
   browse.href='#opportunities';browse.onclick=()=>dialog.close()
   empty.append(text('h3','Your plan is empty'),text('p','Bookmark jobs, companies or events, or save a project task to find it here.'),browse)
   list.append(empty)
  }
 }
 draw()
 dialog.showModal()
}
