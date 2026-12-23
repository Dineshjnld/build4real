// Guides only plan the next action. Text stays in the page until the owner
// chooses an existing destination and explicitly submits there.
const $=id=>document.getElementById(id)
const names={discover:'Map scout',opportunities:'Event finder',projects:'Project partner',startups:'Career scout',builders:'Team finder',workspace:'Referral guide'}
const tones={discover:'#71f4ef',opportunities:'#ffc470',projects:'#b4eb89',startups:'#7ed1ff',builders:'#ffb5cd',workspace:'#bda9ff'}
const count=(n,s)=>n+' '+s+(n===1?'':'s')
export function advice(kind,state){
 const {chosen,places,marketSize,companyCount,events,hours,profile,scheduled}=state
 const area=chosen?' in '+chosen:state.region?' for the current filters ('+state.region+')':' across the job index'
 if(!marketSize&&(kind==='discover'||kind==='startups')){
  const elsewhere=places.length>=2?['Compare other cities','Compare '+places.join(' and ')]:null
  return [chosen||state.region?'No indexed roles'+area+'. This only covers the listings currently in Build4Real.':'No current roles in the index. You can still explore events and projects.',
   elsewhere||['Open projects','Find open projects'],['Find online events','Find online hackathons']]
 }
 const pair=[...new Set([chosen,...places].filter(Boolean))].slice(0,2)
 const city=chosen||places[0]
 const compare=pair.length===2?['Compare cities','Compare '+pair.join(' and ')]:null
 const watch=city?['Preview a job watch','Watch jobs in '+city]:null
 const picks=['Map my job picks','Map my job picks']
 switch(kind){
  case 'discover':return [count(marketSize,'indexed role')+area+'. '+(chosen?'Compare this city with another market or preview an alert.':'Select a city on the map to focus my suggestions.'),compare,chosen?watch:['Find online events','Find online hackathons']]
  case 'opportunities':return [count(events,'upcoming event')+' in the current geographic scope. I can narrow the list by format or timing.',['This week','Find online competitions in the next 7 days'],['Hackathons','Find online hackathons']]
  case 'projects':return ['I can narrow project openings to fit your time'+(hours?' of '+hours:'')+'. Choose a draft and add a skill.',['Short projects','Find projects under 90 minutes'],['Open projects','Find open projects']]
  case 'builders':return ['I can help you find a project or open the team finder. Your messages stay private until you choose to send them.',['Find teammates','#builders'],['Projects to join','Find open projects']]
  case 'startups':return [count(companyCount,'employer')+' with indexed roles'+area+'. Confirm each opening on the employer’s site.',watch,picks]
  case 'workspace':return [profile?'You have '+count(scheduled,'active schedule')+'. Review your matches before requesting an introduction.':'I can help you explore matches. A profile lets you rank jobs and review referrals.',picks,['Check referrals','Map my referrals']]
 }
}
export function mountGuides(context){
 const host=$('guide'),orb=$('guide-float'),panel=$('guide-panel'),note=$('guide-note'),draft=$('guide-text')
 // The default dock participates in the navigation layout, including short screens.
 document.querySelector('body > header .tools').before(host)
 const position=$('guide-position'),kind=$('guide-kind'),voice=$('guide-voice'),record=$('guide-record'),speak=$('guide-speak')
 const audio=$('guide-audio'),move=$('guide-move')
 let page='',manual=null,drag=null,recognition=null,utterance=null,ignoreClick=false,lastFocus=null
 let replacing=null,swap=null
 const resetConfirmations=()=>{replacing=swap=null}
 draft.addEventListener('input',resetConfirmations)
 const isOpen=()=>!panel.hidden
 const report=message=>note.textContent=message
 const remember=value=>{try{localStorage.setItem('b4r.guide.position',value)}catch{}}
 try{
  const last=localStorage.getItem('b4r.guide.position')
  if(['auto','left','right','quiet'].includes(last))position.value=last
 }catch{}
 kind.append(new Option('Follow this page','auto'),...Object.entries(names).map(([key,label])=>new Option(label,key)))
 const current=()=>kind.value==='auto'?page:kind.value
 function locationForGuide(){
  if(host.hidden||drag)return
  const docked=!manual&&position.value==='auto'
  host.classList.toggle('in-rail',docked)
  if(docked){
   host.style.removeProperty('left');host.style.removeProperty('top')
   host.dataset.side=innerWidth>=991?'left':'right'
   return
  }
  const diameter=orb.offsetWidth||52
  const right=innerWidth-diameter-14
  const nav=document.getElementById('primary-links')
  const bottom=innerWidth<991?nav.offsetHeight:0
  const top=Math.max(8,innerHeight-diameter-bottom-18)
  const left=position.value==='left'
  const x=manual?manual.x:left?12:right
  let y=manual?manual.y:top
  // Keep a travelling guide away from map zoom, consent and navigation buttons.
  // A deliberate drag always wins. Only settle again when scrolling ends.
  if(!manual&&!isOpen()){
   const protectedItems=page==='discover'?'#browse-meta,#map-state,#map-controls,#area-scan,.street-option,.street-panel,.maplibregl-ctrl,.hub-dot,.hub-cluster':
    page==='workspace'?'#inbox-sync,.scout-switch,.agent-status,.disclosure-row .role-fit,.evidence-preview,.desk-prompt,.desk-search,.role-facts,.trace-results,.preview-place':''
   const protect=protectedItems?[...document.querySelectorAll(protectedItems)].map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height&&r.top<innerHeight&&r.bottom>0):[]
   const safe=(cx,cy)=>!protect.some(r=>cx<r.right+4&&cx+diameter>r.left-4&&cy<r.bottom+4&&cy+diameter>r.top-4)
    &&[5,diameter/2,diameter-5].every(dy=>
     [5,diameter/2,diameter-5].every(dx=>!document.elementsFromPoint(cx+dx,cy+dy).some(el=>
      !host.contains(el)&&el.closest('a,button,input,select,textarea,summary,[role="button"],header,h1,h2,h3,h4,p,small,strong,label,#city-sort,.street-panel,#browse-meta'))))
    for(let cy=top;cy>=12;cy-=diameter+9){
     if(safe(x,cy)){y=cy;break}
    }
  }
  const clamp=(n,max)=>Math.max(8,Math.min(n,max))
  host.style.left=clamp(x,right)+'px'
  host.style.top=clamp(y,top)+'px'
  host.dataset.side=x<innerWidth/2?'left':'right'
 }
 function describe(){
  const mode=current()
  host.dataset.kind=mode
  host.style.setProperty('--eyes',tones[mode])
  $('guide-heading').textContent=names[mode]
  orb.setAttribute('aria-label',(isOpen()?'Close ':'Open ')+names[mode]+' assistant')
  orb.title=names[mode]+' · Drag to move'
  if(!isOpen())return
  const [summary,...actions]=advice(mode,context())
  $('guide-summary').textContent=summary
  const choices=$('guide-actions')
  choices.replaceChildren()
  for(const [label,query] of actions.filter(Boolean)){
   const b=document.createElement('button')
   b.textContent=label
   b.type='button'
   b.onclick=()=>{
    if(query.startsWith('#')){
     close()
     if(location.hash!==query)location.hash=query
     else document.querySelector('.builder-finder input')?.focus()
     return
    }
    if(draft.value.trim()&&draft.value!==query&&replacing!==b){
     replacing=b
     report('Choose “'+label+'” again to replace your current guide draft.')
     return
    }
    resetConfirmations()
    draft.value=query
    report('Draft ready. You can edit it before handing it over.')
    draft.focus()
   }
   choices.append(b)
  }
 }
 function open(){
  lastFocus=document.activeElement
  panel.hidden=false
  orb.setAttribute('aria-expanded','true')
  describe()
  report(draft.value?'Draft kept in this tab.':'Choose a suggestion or write a request. Nothing is sent automatically.')
  panel.scrollTop=0
  $('guide-close').focus({preventScroll:true})
 }
 function stop(){
  if(recognition){const session=recognition;recognition=null;session.abort()}
  if(utterance){utterance=null;window.speechSynthesis?.cancel()}
  record.textContent='Start listening'
  speak.textContent='Read guide'
  delete host.dataset.talking
 }
 function close(focus=true){
  resetConfirmations()
  stop()
  panel.hidden=true
  orb.setAttribute('aria-expanded','false')
  move.hidden=audio.hidden=true
  voice.setAttribute('aria-expanded','false')
  $('guide-dock').setAttribute('aria-expanded','false')
  describe()
  if(focus)(host.hidden?lastFocus:orb)?.focus({preventScroll:true})
 }
 orb.onclick=e=>{
  if(ignoreClick&&e.detail){ignoreClick=false;return}
  if(isOpen())close();else open()
 }
 $('guide-close').onclick=()=>close()
 $('guide-dock').onclick=()=>{
  move.hidden=!move.hidden
  $('guide-dock').setAttribute('aria-expanded',String(!move.hidden))
  if(!move.hidden)position.focus({preventScroll:true})
 }
 function place(){
  host.hidden=position.value==='quiet'
  manual=null
  remember(position.value)
  if(host.hidden){close(false);$('ask').focus({preventScroll:true})}
  locationForGuide()
 }
 position.onchange=place
 kind.onchange=()=>{stop();describe();report('Your draft stays unchanged when switching guides.')}
 orb.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  ignoreClick=false
  const box=orb.getBoundingClientRect()
  drag={id:e.pointerId,dx:e.clientX-box.x,dy:e.clientY-box.y,x:e.clientX,y:e.clientY}
  orb.setPointerCapture(e.pointerId)
 }
 orb.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6&&!ignoreClick)return
  ignoreClick=true
  host.classList.add('moving')
  host.classList.remove('in-rail')
  const x=Math.max(8,Math.min(innerWidth-orb.offsetWidth-8,e.clientX-drag.dx))
  const y=Math.max(8,Math.min(innerHeight-orb.offsetHeight-8,e.clientY-drag.dy))
  host.style.left=x+'px';host.style.top=y+'px'
  manual={x,y}
 }
 orb.onlostpointercapture=()=>{
  drag=null
  host.classList.remove('moving')
  if(ignoreClick)locationForGuide()
 }
 document.addEventListener('pointerdown',e=>{if(isOpen()&&!host.contains(e.target))close(false)},true)
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&isOpen()){
   close()
   e.stopPropagation()
  }
 },true)
 document.addEventListener('focusin',e=>{
  if(isOpen()&&!host.contains(e.target)&&!e.target.closest('dialog'))close(false)
 })
 const trackDialog=new MutationObserver(()=>{
  if(isOpen()&&document.querySelector('dialog[open]'))close(false)
 })
 trackDialog.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
 window.addEventListener('resize',locationForGuide)
 document.addEventListener('scrollend',()=>{if(!isOpen())locationForGuide()})
 const layers=document.querySelector('.street-option')
 layers?.addEventListener('toggle',()=>{if(!isOpen())locationForGuide()})
 const sizes=new ResizeObserver(()=>{if(!isOpen()&&!manual)locationForGuide()})
 for(const el of document.querySelectorAll('#browse-meta,#atlas,#agent-shelf,#content'))sizes.observe(el)
 window.addEventListener('pagehide',stop)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 document.addEventListener('click',e=>{
  if(!e.target.closest('#guide-resume'))return
  $('bot').close()
  if(host.hidden){position.value='auto';place()}
  open()
 })
 $('guide-pass').onclick=()=>{
  const input=$('ns-input'),text=draft.value.trim()
  if(!text){report('Type a request or choose a suggestion first.');draft.focus();return}
  if(!input||$('ask').disabled||input.closest('[data-turn-active="true"]')){
   report('Ask AI is busy or still loading. Your draft is here.');return
  }
  const previous=input.value
  if(previous&&previous!==text&&swap!==previous){
   swap=previous
   report('Ask AI already has a draft. Choose Review again to swap drafts. The earlier text will stay here.');return
  }
  resetConfirmations()
  stop()
  input.value=text
  draft.value=previous===text?'':previous
  input.dispatchEvent(new Event('input',{bubbles:true}))
  close(false)
  $('ask').click()
 }
 voice.onclick=()=>{
  audio.hidden=!audio.hidden
  voice.setAttribute('aria-expanded',String(!audio.hidden))
  if(audio.hidden){stop();report('Voice off.');return}
  report('Listening starts only when you choose it.')
  panel.scrollTop=panel.scrollHeight
 }
 record.onclick=()=>{
  if(recognition){stop();report('Listening stopped. Your draft is unchanged.');return}
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Speech){report('Speech input is unavailable in this browser. Use typing or keyboard dictation.');return}
  stop()
  try{
   const session=recognition=new Speech()
   session.lang=navigator.language||'en-IN'
   session.interimResults=false
   session.continuous=false
   session.onresult=e=>{
    if(session!==recognition)return
    const transcript=e.results[0][0].transcript.trim()
    const next=[draft.value.trim(),transcript].filter(Boolean).join(' ')
    if(next.length>draft.maxLength)report('Too long to add. Try a shorter phrase.')
    else{resetConfirmations();draft.value=next;report('Review the transcript. Nothing has been submitted.')}
    stop()
   }
   session.onerror=e=>{
    if(session!==recognition)return
    stop()
    report(e.error==='not-allowed'?'Microphone access denied. You can keep typing.':'Could not hear a request. Try again or type instead.')
   }
   session.onend=()=>{if(recognition===session){recognition=null;stop();report('Listening ended. Check your draft.')}}
   session.start()
   host.dataset.talking='listening';record.textContent='Stop listening';report('Listening for one request…')
  }catch{recognition=null;stop();report('Speech input is unavailable. Type your request instead.')}
 }
 speak.onclick=()=>{
  if(utterance){stop();report('Read aloud stopped.');return}
  stop()
  const synth=window.speechSynthesis
  const voices=synth?.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang))||[]
  if(!voices.length||!window.SpeechSynthesisUtterance){report('No local English voice available. You can read the guide here.');return}
  const msg=utterance=new SpeechSynthesisUtterance($('guide-summary').textContent)
  msg.voice=voices.find(v=>v.lang===navigator.language)||voices[0]
  msg.lang=msg.voice.lang
  msg.onend=msg.onerror=e=>{
   if(utterance!==msg)return
   utterance=null;stop();report(e.type==='error'?'Speech unavailable.':'Finished reading.')
  }
  speak.textContent='Stop reading'
  host.dataset.talking='reading';report('Reading the guide aloud…')
  synth.speak(msg)
 }
 function follow(){
  if(isOpen())close(false)
  const screen=document.body.dataset.screen||'discover'
  page=Object.hasOwn(names,screen)?screen:'workspace'
  describe()
  host.hidden=position.value==='quiet'||!Object.hasOwn(names,screen)
  locationForGuide()
 }
 window.addEventListener('hashchange',follow)
 window.addEventListener('b4r:clear-drafts',()=>{
  draft.value=''
  kind.value='auto'
  close(false)
  report('')
  $('guide-summary').textContent=''
  $('guide-actions').replaceChildren()
 })
 follow()
}
