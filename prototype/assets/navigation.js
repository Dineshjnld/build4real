// Every route shares one navigation bar. Only the viewport can change its layout.
const header=document.querySelector('body > header')
const rail=document.querySelector('#rail-toggle')
const primary=document.getElementById('primary-links')
const more=document.getElementById('more-trigger'),panel=document.getElementById('more-views')
const places=document.getElementById('more-places'),builderLink=primary.querySelector('[href="#builders"]')
const ribbon=document.querySelector('.lab-ribbon')
export const viewLinks=[...document.querySelectorAll('#primary-links a,#more-views a[href^="#"],#my-profile,#my-agent')]
const desktop=matchMedia('(min-width:769px)')
const wideNav=matchMedia('(min-width:1141px)')

let hideOnPhone=false
try{hideOnPhone=localStorage.getItem('b4r.nav.mobile')==='compact'}catch{}

const open=()=>panel.matches(':popover-open')
function position(){
 const box=more.getBoundingClientRect()
 panel.style.setProperty('--more-center',box.left+box.width/2+'px')
}
function close(restore=false){
 if(open())panel.hidePopover()
 if(restore)more.focus({preventScroll:true})
}
export function selectView(screen){
 close()
 // Keep the primary bar uncrowded below 1141px by moving Builders into More.
 if(wideNav.matches&&!primary.contains(builderLink))primary.querySelector('[href="#projects"]').after(builderLink)
 if(!wideNav.matches&&!places.contains(builderLink))places.append(builderLink)
 if(ribbon.parentElement!==header)header.append(ribbon)
 const closed=!desktop.matches&&hideOnPhone
 document.body.classList.toggle('links-closed',closed)
 rail.setAttribute('aria-expanded',String(!closed))
 rail.title=closed?'Show navigation':'Hide navigation'
 rail.setAttribute('aria-label',rail.title)
 if(closed&&primary.contains(document.activeElement))rail.focus()
 for(const link of viewLinks){
  if(link.hash==='#'+screen)link.setAttribute('aria-current','page')
  else link.removeAttribute('aria-current')
 }
 const current=panel.querySelector('a[aria-current]')
 more.classList.toggle('current',!!current)
 if(current)more.setAttribute('aria-description','Current view: '+current.textContent)
 else more.removeAttribute('aria-description')
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))
}
rail.onclick=()=>{
 hideOnPhone=!hideOnPhone
 try{localStorage.setItem('b4r.nav.mobile',hideOnPhone?'compact':'open')}catch{}
 selectView(document.body.dataset.screen)
}
desktop.addEventListener('change',()=>selectView(document.body.dataset.screen))
wideNav.addEventListener('change',()=>selectView(document.body.dataset.screen))

window.addEventListener('resize',()=>{if(open())position()})
panel.addEventListener('beforetoggle',event=>{
 const opening=event.newState==='open'
 more.setAttribute('aria-expanded',String(opening))
 if(opening){
  position()
  panel.querySelector('[data-launch="lab-theme"]').textContent=document.body.dataset.theme==='dark'?'Light theme':'Dark theme'
 }
})
panel.addEventListener('click',event=>{
 const control=event.target.closest('a,button')
 if(!control)return
 close(true)
 if(control.dataset.launch)document.getElementById(control.dataset.launch).click()
})
document.addEventListener('focusin',event=>{
 if(open()&&event.target!==more&&!panel.contains(event.target))close()
})
more.addEventListener('keydown',event=>{
 if(!['ArrowDown','ArrowUp'].includes(event.key))return
 event.preventDefault()
 if(!open())panel.showPopover()
 const items=choices()
 items[event.key==='ArrowUp'?items.length-1:0]?.focus()
})
function choices(){
 // The two columns are semantic groups. Arrow keys follow their visual rows.
 return [...panel.querySelectorAll('a,button')].filter(el=>el.offsetWidth)
  .sort((a,b)=>a.offsetTop-b.offsetTop||a.offsetLeft-b.offsetLeft)
}
panel.addEventListener('keydown',event=>{
 if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return
 const items=choices()
 const i=items.indexOf(event.target)
 const step={ArrowDown:2,ArrowUp:-2,ArrowLeft:-1,ArrowRight:1,Home:-i,End:items.length-1-i}[event.key]
 event.preventDefault();items[(i+step+items.length)%items.length]?.focus()
})
document.addEventListener('keydown',event=>{
 if(open()&&event.key==='Escape'){event.preventDefault();close(true);return}
 if(event.defaultPrevented||event.repeat||event.isComposing||!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||event.key!=='\\')return
 if(desktop.matches||document.querySelector('dialog[open],#map-work.wide')||event.target.closest?.('input,textarea,select,[contenteditable]'))return
 event.preventDefault()
 rail.click()
})
