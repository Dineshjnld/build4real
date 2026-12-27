// Public bookmarks share the existing tab-only plan with the task matcher.
const listings=new Map()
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
  else listings.set(key,{kind,title,detail,url})
  syncBookmarks()
 }
 return button
}

export function clearBookmarks(){
 listings.clear()
 list.replaceChildren()
 syncBookmarks()
}
window.addEventListener('b4r:clear-drafts',clearBookmarks)

export function openPlan(tasks,removeTask){
 function draw(){
  list.replaceChildren()
  const row=({kind,title,detail,url},remove)=>{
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
