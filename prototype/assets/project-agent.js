// Team updates are plain text. This label describes the format only. It never
// grants access, identifies a sender or authorizes a project action.
const marker='[Rule-based team agents]\n'
export function isProjectAgentNote(note){
 return typeof note==='string'&&note.startsWith(marker)
}

// Use only the three fields shown in the shared project brief. No transcript,
// evidence, application text, profile settings or network lookup enters a reply.
const questions=[
 ['task','First task','What is our first task?',brief=>brief.task],
 ['status','Next step','What happens next?',brief=>brief.stage==='review'
  ?'In review. The reviewer can request changes or approve the work and ship.'
  :'Active. The contributor can submit work for review.'],
 ['review','Review criteria','How will the work be reviewed?',brief=>brief.done]
]
const oneLine=text=>text.replace(/\s+/gu,' ').trim()
export function projectAgentNote(brief,topic){
 const rule=questions.find(([key])=>key===topic)
 if(!rule||!['active','review'].includes(brief.stage))return ''
 const question=rule[2],answer=rule[3](brief)
 const {sender,partner,reviewer}=brief
 if([sender,partner,answer].some(s=>typeof s!=='string'||!s.trim()||s.includes('\0')))return ''
 const ask=oneLine(sender)+'’s agent ('+(reviewer?'reviewer':'contributor')+')'
 const reply=oneLine(partner)+'’s agent ('+(reviewer?'contributor':'reviewer')+')'
 const note=marker+ask+' · '+question+'\n'+reply+' · '+oneLine(answer)
 // Rust's field() counts Unicode scalar values, including the marker.
 return Array.from(note).length<=500?note:''
}

function trace(action,status,detail){
 // Keep the per-tab history independent of names, project IDs and answers.
 window.dispatchEvent(new CustomEvent('b4r:personal-agent',{detail:{kind:'project',action,status,detail}}))
}
function el(tag,text,cls){
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(text!==undefined)node.textContent=text
 return node
}
function control(label,cls){
 const button=el('button',label,cls)
 button.type='button'
 return button
}

export function projectAgent(brief,{isCurrent,post}){
 const panel=el('details',undefined,'project-agent')
 const summary=el('summary','Ask '+brief.partner+'’s agent')
 const intro=el('p','Both agents use local rules and the shared task, status and review criteria. Your teammate sees the exchange only if you share it.')
 const choices=el('div',undefined,'pa-questions')
 choices.setAttribute('role','group')
 choices.setAttribute('aria-label','Ask about this project')
 const result=el('div',undefined,'pa-result')
 const preview=el('div',undefined,'pa-preview')
 preview.setAttribute('aria-live','polite')
 preview.setAttribute('aria-atomic','true')
 const approve=el('label')
 const consent=el('input')
 consent.type='checkbox'
 consent.autocomplete='off'
 approve.append(consent,el('span','Share this exact preview as '+brief.sender+' with '+brief.partner+'.'))
 const actions=el('div',undefined,'pa-actions')
 const share=control('Approve and share','pa-share'),discard=control('Discard','pa-discard')
 const status=el('small','', 'pa-status')
 status.setAttribute('role','status')
 actions.append(share,discard)
 result.append(el('strong','Private preview'),preview,approve,actions)
 panel.append(summary,intro,choices,result,status)
 let topic='',note='',editing=false,sending=false
 function sync(){
  result.hidden=!note
  consent.disabled=editing||sending
  share.disabled=!note||consent.disabled||!consent.checked
  discard.disabled=sending
  for(const button of choices.children){
   button.disabled=sending
   button.setAttribute('aria-pressed',String(button.dataset.question===topic))
  }
 }
 function clear(message=''){
  note=topic=''
  consent.checked=false
  preview.textContent=''
  status.textContent=message
  sync()
 }
 const draftWarning='Finish or clear your team update first. Posting it will close this preview.'
 const unavailable='This discussion needs a refresh. Check your session and the project status.'
 for(const [key,label] of questions){
  const button=control(label)
  button.dataset.question=key
  button.onclick=()=>{
   if(!panel.open||sending)return
   if(!isCurrent())return clear(unavailable)
   note=projectAgentNote(brief,key)
   if(!note)return clear('This answer is unavailable. Check the shared project brief.')
   topic=key
   consent.checked=false
   preview.textContent=note
   status.textContent=editing?draftWarning:''
   sync()
   trace('Project question','Preview ready','Two rule-based agents consulted the shared brief locally.')
  }
  choices.append(button)
 }
 consent.onchange=sync
 discard.onclick=()=>{
  if(sending)return
  const previous=choices.querySelector('[aria-pressed=true]')
  clear('Preview discarded. Nothing was shared.')
  previous?.focus()
 }
 panel.ontoggle=()=>{
  if(!panel.open&&!sending)clear()
 }
 share.onclick=async()=>{
  if(!panel.open||sending||editing||!consent.checked||!note)return
  if(!isCurrent()||note!==projectAgentNote(brief,topic)||note!==preview.textContent)return clear(unavailable)
  sending=true
  sync()
  status.textContent='Sharing with your teammate…'
  let sent=false
  try{sent=(await post(note))===true}catch{ /* The connection may have closed after posting. */ }
  sending=false
  if(sent){
   clear('Shared in Team discussion.')
   trace('Project exchange','Shared','A member approved and posted one agent exchange.')
  }else{
   clear('Unable to confirm delivery. Refresh the discussion before trying again.')
   trace('Project exchange','Unconfirmed','The approved update could not be confirmed.')
  }
 }
 clear()
 return {panel,setEditing(value){
  editing=value
  if(editing)consent.checked=false
  if(note&&!sending)status.textContent=editing?draftWarning:''
  sync()
 }}
}
