function el(tag,text=''){
 const n=document.createElement(tag)
 n.textContent=text
 return n
}
export function eventTeams(root,teams,request,commit){
 async function act(payload){
  const saved=await commit(payload,'Event team updated.')
  const panel=root.querySelector('.event-teams')
  if(panel){
   panel.open=true
   panel.querySelector('summary').focus()
   if(!saved)panel.prepend(el('p','Change unconfirmed. Check membership, available space and the current invitation code.'))
  }
 }
 const box=el('details')
 box.className='event-teams'
 box.open=false
 box.append(el('summary','Event teams · '+(teams?.length||0)))
 root.append(box)
 if(!teams)return box.append(el('p','Team service unavailable.'))
 box.append(el('p','Private planning groups. Verify eligibility and register with the organizer separately. Anyone with a code can join until the lead replaces it or the team fills up.'))
 function input(parent,name,label,max){
  const wrap=el('label',label),field=el('input')
  field.name=name
  field.maxLength=max
  field.autocomplete='off'
  wrap.append(field)
  parent.append(wrap)
  return field
 }
 function action(parent,label,run){
  const b=el('button',label)
  b.type='button'
  b.onclick=async()=>{
   if(b.disabled)return
   b.disabled=true
   try{await run()}finally{b.disabled=false}
  }
  parent.append(b)
 }
 const title=input(box,'title','Event or team name',120)
 const size=input(box,'capacity','Team limit including you (2–12)',2)
 size.type='number';size.min='2';size.max='12';size.value='4'
 action(box,'Create team',()=>{
  if(!title.value.trim()||!size.value||!size.checkValidity())return (title.value.trim()?size:title).focus()
  if(confirm('Create this group and show your alias to invitees?'))
   return act({op:'team_create',title:title.value,capacity:Number(size.value),confirm:true})
 })
 const code=input(box,'invite','Invitation code',36)
 const preview=el('div')
 preview.setAttribute('role','status')
 code.oninput=()=>preview.replaceChildren()
 action(box,'Preview team',async()=>{
  const invite=code.value.trim()
  if(!invite)return code.focus()
  preview.textContent='Checking invitation…'
  try{
   const team=await request({op:'team_preview',invite})
   if(code.value.trim()!==invite)return
   preview.replaceChildren(el('strong',team.title+' · Lead '+team.lead+' · Limit '+team.capacity))
   const role=input(preview,'role','Your role',60)
   action(preview,'Join and share alias and role',()=>{
    if(!role.value.trim())return role.focus()
    return act({op:'team_join',invite,id:team.id,role:role.value,confirm:true})
   })
  }catch{preview.textContent='Invitation unavailable. Check the code and your connection.'}
 })
 box.append(preview)
 for(const t of teams){
  const card=el('section')
  const save=(op,fields={})=>act({op,id:t.id,confirm:true,...fields})
  card.append(el('h3',t.title+' · '+(1+t.members.length)+'/'+t.capacity),el('p','Lead · '+t.lead))
  for(const member of t.members)card.append(el('p',member.alias+' · '+member.role))
  card.append(el('p',t.milestone||'No milestone set'))
  if(t.mine){
   const goal=input(card,'milestone','Next milestone',250)
   action(card,'Share milestone',()=>goal.value.trim()?save('team_goal',{milestone:goal.value}):goal.focus())
   const invite=el('details')
   invite.append(el('summary','Reveal invitation code'),el('code',t.invite))
   action(invite,'Replace code',()=>confirm('Invalidate the current invitation code?')&&save('team_rotate'))
   card.append(invite)
  }
  const label=t.mine?'Close team for everyone':'Leave team'
  action(card,label,()=>confirm(label+'?')&&save(t.mine?'team_close':'team_leave'))
  box.append(card)
 }
}
