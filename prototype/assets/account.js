// Local WebAuthn runs on localhost. Only the short-lived public options and
// signed response cross origins. Workspace cookies stay on the IP host.
const passkeyHost=location.protocol==='https:'?location.origin:'http://localhost:'+location.port
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('b4r.account'):null
const text=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const date=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const shield='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 3.5 5.7v5c0 5.7 4.6 9.4 8.5 11.3 3.9-1.9 8.5-5.6 8.5-11.3v-5Z"/><path d="m8.5 11.8 2.5 2.6 4.8-5.1"/></svg>'
async function send(route,payload){
 const r=await fetch('/api/auth/'+route,{
  redirect:'error',cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000),
  ...payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{}
 })
 const result=await r.json().catch(()=>null)
 if(!r.ok||!result)throw Object.assign(Error(result?.error||'Could not check your account. Try again.'),{status:r.status})
 return result
}
let leaving=false,busy=false,expiryTimer,expected,checking
function resetPage(clearProfile=true){
 if(leaving)return
 leaving=true
 if(clearProfile)window.dispatchEvent(new Event('b4r:clear-drafts'))
 document.body.replaceChildren()
 location.reload()
}
channel?.addEventListener('message',event=>{
 if(event.data==='changed')resetPage()
 if(event.data==='verified')resetPage(false)
})
export function changedAccount(){channel?.postMessage('changed')}

export function watchAccount(profile){
 if(profile?.expires===expected)return
 expected=profile?.expires
 clearTimeout(expiryTimer)
 if(expected)checkAccount()
}
export function checkAccount(){
 if(!expected||busy||leaving||checking)return
 const previous=expected
 checking=send('status').then(s=>{
  if(busy||previous!==expected)return
  if(!s.signedIn||s.expires!==expected){resetPage();return}
  clearTimeout(expiryTimer)
  expiryTimer=setTimeout(checkAccount,Math.max(2000,Date.parse(s.sessionExpires)-Date.now()+300))
 }).catch(()=>{if(expected===previous)expiryTimer=setTimeout(checkAccount,30000)}).finally(()=>{checking=null})
}
window.addEventListener('pageshow',checkAccount)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAccount()})

function verify(op,label,signal){
 const child=window.open(passkeyHost+'/passkey','_blank','popup,width=448,height=540')
 if(!child)throw Error('Allow pop-ups for this site and try again.')
 return new Promise((resolve,reject)=>{
  let ready=false,options,sent=false,finished=false
  const stop=()=>{
   window.removeEventListener('message',receive)
   signal.removeEventListener('abort',cancel)
   clearInterval(closed)
   clearTimeout(timer)
   child.close()
  }
  const fail=error=>{stop();reject(error)}
  const cancel=()=>fail(Error('Passkey check cancelled.'))
  const closed=setInterval(()=>{if(child.closed)cancel()},400)
  const timer=setTimeout(()=>fail(Error('The request expired. Start again.')),120000)
  const start=()=>{
   if(!ready||!options||sent||signal.aborted||child.closed)return
   sent=true
   child.postMessage({type:'b4r.passkey.start',op,publicKey:options.publicKey},passkeyHost)
  }
  function receive(event){
   if(event.source!==child||event.origin!==passkeyHost||finished)return
   const {type,credential,reason}=event.data||{}
   if(type==='b4r.passkey.ready'){ready=true;start()}
   if(type==='b4r.passkey.cancel')fail(Error(reason==='InvalidStateError'?'This passkey is already registered. Choose a different one.':'Passkey verification was cancelled or is unavailable.'))
   if(type==='b4r.passkey.finish'&&sent&&credential){
    finished=true
    stop()
    send('finish',{credential}).then(resolve,reject)
   }
  }
  signal.addEventListener('abort',cancel,{once:true})
  window.addEventListener('message',receive)
  send('begin',{op,label,confirm:true}).then(value=>{options=value;start()}).catch(fail)
 })
}
const primary=(op,label)=>'<button type="button" class="ac-primary" data-op="'+op+'">'+label+'</button>'
function row(icon,title,sub,current,action,id){
 return '<li><i aria-hidden="true" class="ac-'+icon+'"></i><div><strong>'+text(title)+'</strong><p>'+text(sub)+'</p></div>'+
  (current?'<span class="ac-now">Current</span>':'<button data-op="'+action+'" data-id="'+text(id)+'">'+(action==='remove_key'?'Remove':'End')+'</button>')+'</li>'
}
function summary(s){
 if(!s.signedIn)return '<div class="ac-intro">'+shield+'<div><h3>Welcome back</h3><p>Use a passkey saved for this site to return to your workspace.</p></div></div>'+
  primary('login','Sign in with a passkey')+'<button data-op="join">Create a demo profile</button><p>A demo profile expires after seven days. Sign-in won’t extend its lifetime.</p>'
 const stale=s.protected&&!s.fresh
 const keys=s.keys.map(k=>row('key',k.label,k.used?'Used '+date(k.used):'Added '+date(k.added),k.current,'remove_key',k.id))
 const sessions=s.sessions.map(d=>row('device',d.device,(d.key?d.key+' · ':'')+'Since '+date(d.issued),d.current,'end_session',d.id))
 return '<div class="ac-intro">'+shield+'<div><h3>'+(s.protected?'Passkey enabled':'Keep access to your workspace')+'</h3><p>'+
  (s.protected?'This session ends '+date(s.sessionExpires)+'.':'Add a passkey to sign back in after you close a session.')+
  ' Demo expires '+date(s.expires)+'.</p></div></div>'+
  (stale?'<p>Verify again to change passkeys, end other sessions or delete your profile.</p>'+primary('verify','Verify again'):'')+
  (keys.length?'<section><h3>Passkeys <span>'+keys.length+' / 4</span></h3><ul>'+keys.join('')+'</ul></section>':'')+
  (keys.length<4&&!stale?(keys.length?'<details><summary>Add another passkey</summary>':'')+'<form><label for="ac-name">Passkey name</label><div><input id="ac-name" autocomplete="off" value="My device" required maxlength="48">'+
   '<button class="ac-primary" type="submit">'+(keys.length?'Add passkey':'Create passkey')+'</button></div>'+
   '<p>Your password manager saves a passkey for this site with your demo alias. Remove it there when the demo ends.</p></form>'+(keys.length?'</details>':''):'')+
  '<section><h3>Active sessions <span>'+sessions.length+'</span></h3><ul>'+sessions.join('')+'</ul></section>'+
  '<div class="ac-actions"><button data-op="logout">Sign out</button>'+(sessions.length>1?'<button data-op="end_others">End other sessions</button>':'')+'</div>'+
  (s.protected?'':'<p>Without a passkey, signing out permanently ends your access. Use Delete demo profile to remove your data first.</p>')
}
export function accountControls(themeButton,join){
 const trigger=document.createElement('button')
 trigger.id='account-control'
 trigger.setAttribute('aria-label','Account and security')
 trigger.title='Account and security'
 trigger.setAttribute('aria-haspopup','dialog')
 trigger.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20v-1a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v1"/></svg>'
 themeButton.after(trigger)
 const dialog=document.createElement('dialog')
 dialog.id='account-panel'
 dialog.setAttribute('aria-labelledby','ac-title')
 dialog.innerHTML='<div class="ac-head"><h2 id="ac-title">Account and security</h2><button aria-label="Close account" data-op="close"></button></div><div class="ac-main"></div><p role="status" tabindex="-1"></p>'
 document.body.append(dialog)
 const content=dialog.querySelector('.ac-main'),message=dialog.querySelector('[role=status]')
 let abort,snapshot
 async function refresh(note=''){
  const signal=abort.signal
  const latest=await send('status')
  if(signal.aborted)return
  snapshot=latest
  content.innerHTML=summary(snapshot)
  message.textContent=note
  if(note)message.focus()
 }
 async function run(action){
  if(busy)return
  busy=true
  content.inert=true
  message.textContent='Checking account…'
  const signal=abort.signal
  try{await action()}
  catch(error){
   if(signal.aborted)return
   if(error.status===428)await refresh(error.message).catch(()=>{message.textContent=error.message})
   else{
    if(!content.children.length)content.innerHTML='<button data-op="retry">Try again</button>'
    message.textContent=error.status||error.name==='Error'?error.message:'The local server is unavailable. Try again.'
    message.focus()
   }
  }finally{busy=false;content.inert=false}
 }
 const ceremony=(op,label)=>run(async()=>{
  message.textContent='Continue in the passkey window.'
  await verify(op,label,abort.signal)
  if(op==='login'){changedAccount();resetPage();return}
  channel?.postMessage('verified')
  if(!dialog.open){resetPage(false);return}
  await refresh(op==='register'?'Passkey added. You can sign in again on this computer.':'Passkey verified for five minutes.')
  setTimeout(checkAccount,0)
 })
 trigger.onclick=()=>{
  if(busy||dialog.open)return
  abort=new AbortController()
  dialog.showModal()
  run(()=>refresh())
 }
 dialog.onclose=()=>{
  abort.abort()
  snapshot=null
  content.replaceChildren()
  message.textContent=''
 }
 dialog.onsubmit=event=>{
  event.preventDefault()
  const name=dialog.querySelector('input')
  if(!name.value.trim()){message.textContent='Enter a passkey name.';name.focus();return}
  ceremony('register',name.value.trim())
 }
 dialog.onclick=event=>{
  const button=event.target.closest('[data-op]')
  if(!button)return
  const {op,id}=button.dataset
  if(op==='close'){dialog.close();return}
  if(busy)return
  if(op==='retry'){run(()=>refresh());return}
  if(op==='join'){dialog.close();join();return}
  if(['verify','login'].includes(op)){ceremony(op);return}
  const confirmText={
   logout:snapshot.protected?'Sign out of this browser?':'Without a passkey you cannot sign back in. Sign out anyway?',
   end_session:'End this session on the other device?',
   end_others:'Sign out of every other session?',
   remove_key:'Remove this passkey and end its sessions? Remove the saved passkey from your password manager separately.'
  }
  if(!confirmText[op]||!confirm(confirmText[op]))return
  run(async()=>{
   await send('manage',{op,id,confirm:true})
   if(op==='logout'){changedAccount();resetPage();return}
   await refresh(op==='remove_key'?'Passkey removed.':'Session list updated.')
  })
 }
 window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close()})
 return trigger
}
