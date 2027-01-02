const modes={approval:'Approval requests only',summary:'Milestones and decisions',live:'All collaboration updates',silent:'Silent'}
const el=(tag,text,cls='')=>{
 const node=document.createElement(tag)
 node.className=cls
 if(text)node.textContent=text
 return node
}
function button(title,run,primary=false){
 const node=el('button',title,primary?'own-action':'own-link')
 node.type='button'
 node.onclick=run
 return node
}
function link(title,href){
 const a=el('a',title,'own-link')
 a.href=href
 if(href.startsWith('https://')){
  a.target='_blank'
  a.rel='noopener noreferrer'
 }
 return a
}
// A single-use login challenge stays in this pane, never in storage or logs.
export function telegramURL(url){
 if(typeof url!=='string')return null
 if(/^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}(?:\?start=[A-Za-z0-9_-]{1,64})?$/.test(url))return url
 if(/^https:\/\/t\.me\/newbot\/[A-Za-z0-9_]{5,32}\/[A-Za-z0-9_]{5,32}\?name=[a-zA-Z0-9+_%.-]{1,180}$/.test(url))return url
 return null
}
export function telegramAppURL(url){
 const safe=telegramURL(url)
 if(!safe)return null
 const {pathname,searchParams}=new URL(safe)
 const [,route,manager,username]=pathname.split('/')
 if(route==='newbot'){
  const params=new URLSearchParams({manager,username,name:searchParams.get('name')})
  return 'tg://newbot?'+params
 }
 const params=new URLSearchParams({domain:route})
 if(searchParams.has('start'))params.set('start',searchParams.get('start'))
 return 'tg://resolve?'+params
}
function telegramLinks(label,url){
 return [link('Open Telegram app',telegramAppURL(url)),link(label,url)]
}
async function request(signal,path,payload){
 const res=await fetch('/api/telegram/'+path,{
  signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]),
  cache:'no-store',redirect:'error',credentials:'same-origin',
  ...payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{}
 })
 if(!res.ok)throw Object.assign(Error('Telegram unavailable'),{status:res.status})
 return res.json()
}
export function telegramLabel(status){
 if(!status?.enabled)return 'Unavailable'
 if(status.error)return 'Needs attention'
 if(status.connected)return status.active?'Connected':'Start your bot'
 return status.pending?'Awaiting Telegram':'Disconnected'
}
export const telegramStatus=signal=>request(signal,'status')
export function mountConnections(pane,{publicDemo,offline,profile,signal}){
 const header=el('div',null,'connection-heading'),state=el('span','Checking…')
 const body=el('div',null,'connection-body'),notice=el('p')
 const privacy=el('details')
 header.append(el('h2','Telegram'),state)
 state.setAttribute('role','status')
 notice.setAttribute('role','status')
 privacy.append(el('summary','Privacy and permissions'),
  el('p','Link only your own Telegram account. Build4Real stores the account link and bot credentials until disconnection or account expiry. Telegram processes the notices you choose under its own policy.'),
  el('p','Collaboration events stay for up to seven days. Update IDs are kept for one day to prevent repeats. This integration does not save Telegram chat text. Your model keys stay separate.'),
  el('p','Review requests on Build4Real before sharing details. Disconnect to stop new notices. Delete old messages separately in Telegram.'),
  link('Telegram privacy policy','https://telegram.org/privacy'))
 pane.append(header,el('p','Get updates from your agent in a private chat. You can keep using the website without Telegram.'),body,notice,privacy,link('View agent activity','#mission'))
 const signIn=()=>button('Open account',()=>document.getElementById('account-control')?.click(),true)
 if(publicDemo||offline||!profile){
  state.textContent=publicDemo?'Public demo':offline?'Offline':'Sign in required'
  if(publicDemo)body.append(el('p','Use the account app to link a personal bot or choose the shared bot.'),link('Open account app','https://build4real-app.onrender.com/#agent/connections'))
  else if(!offline)body.append(signIn())
  else body.append(el('p','Reconnect your workspace to check your connection.'))
  return
 }
 let busy=false,timer,launchURL,last,ended=false
 function clear(){
  ended=true
  clearTimeout(timer)
  launchURL=last=null
  body.replaceChildren()
  notice.textContent=''
  state.textContent='Session ended'
 }
 signal.addEventListener('abort',clear,{once:true})
 window.addEventListener('b4r:clear-drafts',clear,{signal})
 window.addEventListener('focus',()=>{if(last?.pending||last?.upgrade_url||last?.connected&&!last.active)refresh()},{signal})
 function paint(status){
  const {enabled,connected,active,pending,verify,mode,kind,username,url,error}=status
  state.textContent=telegramLabel(status)
  body.replaceChildren()
  if(!enabled){
   body.append(el('p','Telegram is disabled on this server. Review requests in your browser.'),link('Open exchanges','#agent/exchanges'))
   body.append(button('Check again',()=>{last=null;refresh()}))
   if(connected||pending)body.append(button('Disconnect',()=>{
    if(confirm('Remove this Telegram connection?'))refresh('disconnect',{})
   }))
   return
  }
  if(status.team_updates_available===false)body.append(el('p',
   'Telegram can open team conversations. New team messages are available in the website inbox until this server enables Telegram delivery.'))
  const chooser=el('select')
  const label=el('label','Notifications')
  for(const [id,text] of Object.entries(modes))chooser.add(new Option(text,id))
  chooser.value=Object.hasOwn(modes,mode)?mode:'approval'
  label.append(chooser)
  const buttons=el('div',null,'connection-actions')
  if(!connected&&!pending){
   const sharedOnly=status.managed_available===false
   body.append(label,el('p',sharedOnly?'Personal bot creation is disabled. Link the shared bot in a private chat within ten minutes.':'Start the manager bot and confirm creation in Telegram. The shared bot skips creation. Links expire in ten minutes.'))
   const connect=kind=>refresh('connect',{kind,mode:chooser.value})
   if(!sharedOnly)buttons.append(button('Create personal Telegram bot',()=>connect('managed'),true))
   buttons.append(button('Use shared bot',()=>connect('shared'),sharedOnly))
  }else{
   const destination=telegramURL(url)||launchURL
   if(connected)body.append(el('strong',(kind==='managed'?'Personal bot':'Shared bot')+(username?' · @'+username:'')))
   if(error)body.append(el('p','Telegram could not deliver updates. Check the bot in Telegram or reconnect.'))
   if(pending&&verify){
    const form=el('form'),field=el('label','Enter the code from your own Telegram chat'),input=el('input')
    input.required=true
    input.pattern='[0-9a-fA-F]{8}'
    input.maxLength=8
    input.autocomplete='off'
    input.placeholder='8 characters'
    field.append(input)
    form.append(field,el('button','Verify account','own-action'))
    form.onsubmit=e=>{e.preventDefault();refresh('confirm',{code:input.value})}
    body.append(form)
   }else{
    if(pending||!active)body.append(el('p',destination?.includes('/newbot/')?'Keep the suggested username, confirm creation in Telegram, then start your new bot.':'Open Telegram and tap Start. Follow the instructions there, then return here. Keep your link private.'))
    if(destination)buttons.append(...telegramLinks('Open Telegram website',destination))
    else if(pending)body.append(el('p','If you lost your link, cancel this request to start again.'))
   }
   if(connected){
    if(active&&kind==='shared'&&status.managed_available){
     const upgrade=telegramURL(status.upgrade_url)
     if(upgrade?.startsWith('https://t.me/newbot/')){
      body.append(el('p','Keep the suggested username and confirm within ten minutes. Your shared bot remains connected until creation. Start the new bot to resume notices.'))
      buttons.append(...telegramLinks('Finish via Telegram website',upgrade),button('Cancel upgrade',()=>refresh('cancel-upgrade',{})))
     }else{
      buttons.append(button('Create personal Telegram bot',()=>refresh('upgrade',{})))
     }
    }
    if(active)body.append(el('p','Use /research for role matches, /teams for projects, /referrals for introductions and /messages for conversations. Send /testalert to check delivery without changing your settings.'))
    body.append(label)
    buttons.append(button('Save preferences',()=>refresh('preferences',{mode:chooser.value}),true))
    if(kind==='managed')buttons.append(button('Rotate bot token',()=>{
     if(confirm('Replace the current bot token? The existing credential will stop working.'))refresh('rotate',{})
    }))
   }
   buttons.append(button('Check status',()=>refresh()),button(pending?'Cancel request':'Disconnect',()=>{
    if(confirm(pending?'Cancel this Telegram link?':'Stop notices and remove this Telegram connection?'))refresh('disconnect',{})
   }))
  }
  body.append(buttons)
 }
 async function refresh(path,payload){
  if(busy||ended||signal.aborted)return
  clearTimeout(timer)
  busy=true
  body.setAttribute('aria-busy','true')
  if(path){
   notice.textContent='Updating connection…'
   body.querySelectorAll('button,select').forEach(n=>n.disabled=true)
  }
  try{
   if(path){
    const result=await request(signal,path,payload)
    if(ended||signal.aborted)return
    launchURL=telegramURL(result.url)
    if(path==='connect'&&!launchURL)throw Error('Invalid destination')
   }
   const status=await telegramStatus(signal)
   if(ended||signal.aborted)return
   if(!status.pending)launchURL=null
   if(path||JSON.stringify(last)!==JSON.stringify(status))paint(status)
   last=status
   notice.textContent=({preferences:'Notification preferences saved.',disconnect:'Connection removed.',rotate:'Bot token replaced.'})[path]||''
   if(status.pending||status.upgrade_url||status.connected&&!status.active)timer=setTimeout(()=>refresh(),8000)
  }catch(e){
   if(ended||signal.aborted)return
   last=null
   state.textContent='Unavailable'
   notice.textContent=''
   body.replaceChildren()
   if(e.status===401||e.status===403&&path!=='confirm')body.append(el('p','Sign in with your account to manage bots.'),signIn())
   else body.append(el('p',e.status===429?'Too many requests. Wait a minute and check again.':path==='confirm'?'Verification failed. Check your code and link expiry.':'Could not confirm connection status. Check again before repeating an action.'),button('Check again',()=>refresh()))
  }finally{
   busy=false
   body.removeAttribute('aria-busy')
  }
 }
 refresh()
}
