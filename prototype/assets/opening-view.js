// Opening views change presentation only. All underlying tools keep their
// existing privileges and require the same approvals in every view.
const layouts=[
 ['overview','Overview','Start with your scout and any active conversations.','panels-top-left'],
 ['jobs','Job picks','See matches for the skills you enabled.','briefcase-business'],
 ['offers','My offers','Manage your referral offers while you look for work.','users-round'],
 ['inbox','Inbox','Review requests, questions and private conversations.','folders'],
 ['projects','Projects','See your projects and team applications first.','code-xml'],
 ['startup','Startup','Check your company listing and its review status.','building-2']
]
const byId=id=>document.getElementById(id)
export function openingViews(save){
 const trigger=document.createElement('button')
 trigger.id='view-picker'
 trigger.hidden=true
 trigger.title='Choose your opening view'
 trigger.setAttribute('aria-haspopup','dialog')
 byId('page-name').after(trigger)
 let profile=null
 const dialog=document.createElement('dialog')
 dialog.id='view-editor'
 dialog.setAttribute('aria-labelledby','view-title')
 dialog.innerHTML=`<form>
   <div class="vp-head"><h2 id="view-title">Choose your opening view</h2><button type="button" aria-label="Close view settings"></button></div>
   <p>Choose what appears first when you open Workspace. All tools and permissions stay the same.</p>
   <fieldset><legend class="sr">Opening view</legend></fieldset>
   <p role="status"></p>
   <div class="vp-bottom"><span>Private to your profile</span><button type="submit" class="primary">Save view</button></div>
 </form>`
 document.body.append(dialog)
 const form=dialog.querySelector('form'),group=form.querySelector('fieldset'),submit=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]')
 for(const [id,title,description,image] of layouts){
  const label=document.createElement('label')
  label.innerHTML='<span class="vp-icon"></span><input type="radio" name="view"><strong></strong><span class="vp-note"></span>'
  label.querySelector('input').value=id
  label.querySelector('strong').textContent=title
  label.querySelector('.vp-note').textContent=description
  label.querySelector('.vp-icon').style.setProperty('--vp-icon','url('+image+'.svg)')
  group.append(label)
 }
 let original,revision,saving=false
 function update(){
  submit.disabled=saving||form.elements.view.value===original
 }
 form.onchange=update
 const close=form.querySelector('[type=button]')
 close.onclick=()=>dialog.close()
 dialog.oncancel=event=>{if(saving)event.preventDefault()}
 trigger.onclick=()=>{
  if(!profile||saving)return
  original=profile.workspaceView||'overview'
  revision=profile.workspaceRevision
  form.elements.view.value=original
  status.textContent=''
  update()
  dialog.showModal()
  group.querySelector(':checked').focus({preventScroll:true})
 }
 form.onsubmit=async event=>{
  event.preventDefault()
  if(saving||submit.disabled)return
  const view=form.elements.view.value
  saving=group.disabled=close.disabled=true
  status.textContent='Saving your view…'
  update()
  try{
   await save({op:'workspace_view',view,revision,confirm:true})
   if(dialog.open)dialog.close()
  }catch(error){status.textContent=error.message}
  finally{saving=group.disabled=close.disabled=false;update()}
 }
 return next=>{
  profile=next
  trigger.hidden=!next
  if(!next&&dialog.open)dialog.close()
  if(!next)return
  const chosen=layouts.find(row=>row[0]===next.workspaceView)||layouts[0]
  trigger.textContent=chosen[1]
  trigger.setAttribute('aria-label','Start in '+chosen[1]+' · Choose opening view')
 }
}
