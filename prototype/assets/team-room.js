// Project membership comes from the session-scoped API. It includes only the
// owner's applications or the caller's own request. Never infer access by alias.
import {isProjectAgentNote,projectAgent} from './project-agent.js'

const selected=new WeakMap()
function teammate(project){
 if(typeof project.mine!=='boolean'||!Array.isArray(project.requests))return
 if(!project.mine&&project.requests.length!==1)return
 const accepted=project.requests.filter(request=>request.state==='accepted')
 if(accepted.length===1)return accepted[0]
}
function element(tag,text,cls){
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!==undefined)n.textContent=text
 return n
}
export function teamRoom(root,data,act,selectionOwner=root){
 if(!data?.profile||typeof act!=='function')return
 const expiry=Date.parse(data.profile.expires)
 if(!Number.isFinite(expiry)||expiry<=Date.now())return
 const rooms=[]
 for(const project of data.projects||[]){
  if(!['active','review','shipped'].includes(project.stage))continue
  const accepted=teammate(project)
  if(!accepted)continue
  rooms.push({project,accepted})
 }
 if(!rooms.length)return
 const section=element('section',undefined,'team-room')
 section.setAttribute('aria-label','Team discussion')
 const top=element('div',undefined,'tr-head')
 const title=element('h2','Team discussion')
 const picker=element('select')
 picker.setAttribute('aria-label','Discussion project')
 for(const {project} of rooms)picker.add(new Option(project.name,project.id))
 const last=selected.get(selectionOwner)
 const hash=location.hash
 if(last?.expiry===expiry&&last.hash===hash&&rooms.some(r=>r.project.id===last.id))picker.value=last.id
 else if(location.hash.startsWith('#messages/team/')){
  const session=location.hash.split('/')[2]?.toLowerCase()
  const match=session&&rooms.find(r=>r.accepted.id===session)
  if(match)picker.value=match.project.id
 }
 const pane=element('div',undefined,'tr-pane')
 top.append(title,picker)
 section.append(top,pane)
 root.append(section)
 function render(){
  const {project:p,accepted}=rooms[picker.selectedIndex]
  selected.set(selectionOwner,{id:p.id,expiry,hash})
  const summary=element('div',undefined,'tr-overview')
  summary.append(element('strong',p.task),element('span',p.stage==='shipped'?'Shipped':p.stage==='review'?'In review':'Active','tr-stage'))
  const team=element('div',undefined,'tr-team')
  team.append(element('span',p.owner+' · Reviewer'+(p.mine?' (you)':'')),element('span',accepted.alias+' · Contributor'+(!p.mine?' (you)':'')))
  const info=element('details'),brief=element('summary','Review criteria')
  info.append(brief,element('p',p.done))
  if(accepted.evidence)info.append(element('strong','Submitted evidence'),element('p',accepted.evidence))
  const notes=p.updates||[]
  const thread=element('div',undefined,'tr-thread')
  const feed=element('ol')
  feed.setAttribute('aria-label','Project updates')
  for(const {alias,note} of notes){
   const message=element('li')
   if(isProjectAgentNote(note))message.className='tr-agent-note'
   message.append(element('strong',alias),element('span',note))
   feed.append(message)
  }
  const caption=element('strong',notes.length+(notes.length===1?' update':' updates'))
  thread.append(caption)
  if(notes.length)thread.append(feed)
  else thread.append(element('p',p.stage==='shipped'?'This team shipped without posting updates.':'No updates yet. Share a decision, a blocker or the next step.'))
  const aside=element('div',undefined,'tr-context')
  aside.append(summary,team,info)
  pane.replaceChildren(aside,thread)
  if(notes.length)feed.scrollTop=feed.scrollHeight
  if(p.stage==='shipped'){
   thread.append(element('small','Read only · This project has shipped.'))
   return
  }
  const form=element('form'),entry=element('textarea')
  entry.setAttribute('aria-label','New team update')
  entry.placeholder='Write a team update…'
  entry.maxLength=500;entry.rows=2;entry.required=true;entry.autocomplete='off'
  const footer=element('div',undefined,'tr-actions'),submit=element('button','Post update')
  const recipient=p.mine?accepted.alias:p.owner
  const hint=element('small','Shared with '+recipient+' only. Avoid personal details.')
  hint.setAttribute('role','status')
  submit.type='submit';submit.disabled=true
  footer.append(hint,submit)
  form.append(entry,footer);thread.append(form)
  const {id,revision,stage,task,done}=p
  const isCurrent=()=>form.isConnected&&picker.value===id&&!entry.disabled&&Date.now()<expiry&&
   p.id===id&&p.revision===revision&&p.stage===stage&&teammate(p)===accepted
  // Use the same session and revision checks as human updates. Never include
  // profile settings, application notes or private team messages in the brief.
  const transport={
   isCurrent,
   async post(note){
    if(!isCurrent()||entry.value.trim())return false
    entry.disabled=submit.disabled=picker.disabled=true
    try{
     return await act({op:'update',id,revision,note},'Agent exchange shared.')
    }finally{
     if(form.isConnected){
      entry.disabled=picker.disabled=false
      submit.disabled=!entry.value.trim()||entry.value.includes('\0')
     }
    }
   }
  }
  const assistant=projectAgent({sender:data.profile.alias,partner:recipient,reviewer:p.mine,stage,task,done},transport)
  // These are plain-text requests, never credentials or instructions to execute.
  // Only match fixed questions. Replies use the recipient's current project brief.
  const role=p.mine?'Reviewer':'Contributor',peer=p.mine?'Contributor':'Reviewer'
  const rules=[
   ['What should we build?',task],
   ['What will pass review?',done],
   ['Who acts next?',stage==='review'?'Reviewer checks the submitted evidence.':'Contributor submits work for review.']
  ]
  const ask=(from,q)=>'['+from+' agent asks] '+q
  const incoming=rules.find(([q])=>notes.at(-1)?.note===ask(peer,q))
  const live=element('section',undefined,'project-agent live-agent')
  const choice=element('select')
  choice.setAttribute('aria-label','Question for teammate agent')
  rules.forEach(([q],i)=>choice.add(new Option(q,i)))
  const draft=element('p',undefined,'live-draft')
  const send=element('button',incoming?'Approve & reply':'Approve & ask')
  send.type='button'
  const build=()=>incoming?'['+role+' agent replies] '+incoming[1].slice(0,460):ask(role,rules[choice.selectedIndex][0])
  choice.onchange=()=>draft.textContent=build()
  choice.onchange()
  live.append(element('strong','Agent link · '+recipient),element('p',incoming?
   'Your browser drafted a reply from this project. Review before sharing.':
   'Send a question to your teammate. Their browser drafts the reply for their approval.'))
  if(!incoming)live.append(choice)
  live.append(draft,send)
  send.onclick=async()=>{
   if(send.disabled||draft.textContent!==build()||!isCurrent())return
   send.disabled=choice.disabled=true
   try{
    if(await transport.post(build()))return
   }catch{}
   send.textContent='Refresh to check delivery'
  }
  pane.append(live,assistant.panel)
  entry.oninput=()=>{
   submit.disabled=!entry.value.trim()||entry.value.includes('\0')
   picker.disabled=!!entry.value.trim()
   send.disabled=picker.disabled
   assistant.setEditing(picker.disabled)
  }
  form.onsubmit=async event=>{
   event.preventDefault()
   const note=entry.value.trim()
   if(submit.disabled||!note||note.length>500||note.includes('\0'))return
   if(Date.now()>=expiry){
    section.replaceChildren(element('p','Session expired. Refresh to sign in again.'))
    return
   }
   entry.disabled=submit.disabled=picker.disabled=true
   hint.textContent='Posting update…'
   try{
    await act({op:'update',id:p.id,revision:p.revision,note},'Update posted.')
   }catch{
    hint.textContent='Unable to confirm delivery. Refresh before retrying.'
   }finally{
    // The normal action reloads the authorized board, including this room.
    if(form.isConnected){
     entry.disabled=submit.disabled=false
     if(hint.textContent==='Posting update…')hint.textContent='Refresh to check delivery.'
    }
   }
  }
 }
 picker.onchange=render
 render()
}
