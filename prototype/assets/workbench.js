// @ts-check
/** Shared navigation controls. The application owns routing and preference storage. */
export function installShortcuts(viewLinks){
 const dialog=document.querySelector('#work-actions')
 const routes=document.querySelector('#route-jumps')
 const launcher=document.querySelector('#work-menu')
 if(!(dialog instanceof HTMLDialogElement)||!routes||!(launcher instanceof HTMLButtonElement))return
 const open=()=>dialog.showModal()
 launcher.onclick=open
 document.getElementById('skip-main')?.addEventListener('click',event=>{
  event.preventDefault()
  document.querySelector('#home:not([hidden]) #home-title,body:not([data-screen=home]) #page-name')?.focus()
 })
 document.getElementById('appearance')?.addEventListener('click',()=>{
  document.getElementById('workspace-theme')?.click()
  dialog.close()
 })
 document.getElementById('route-assist')?.addEventListener('click',()=>{
  dialog.close()
  document.getElementById('ask')?.click()
 })
 for(const target of viewLinks){
  if(!(target instanceof HTMLAnchorElement))continue
  const link=document.createElement('a')
  link.textContent=target.textContent
  link.href=target.hash
  link.onclick=()=>dialog.close()
  routes.append(link)
 }
 for(const [route,label] of Object.entries({
  builders:'Builders',startups:'Company careers',studio:'Agent studio',
  playground:'Playground',knowledge:'Knowledge'
 })){
  const link=document.createElement('a')
  link.href='#'+route
  link.textContent=label
  link.onclick=()=>dialog.close()
  routes.append(link)
 }
 document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key==='.'&&!document.querySelector('dialog[open]')){
   event.preventDefault()
   open()
  }
 })
}
