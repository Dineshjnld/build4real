// Only layout choices persist. A laptop preference should never hide phone navigation.
const header=document.querySelector('body > header')
const rail=document.querySelector('#rail-toggle')
const tip=document.querySelector('#rail-tip')
const brand=header.querySelector('.brand')
const caption=document.createElement('span')
caption.textContent=brand.lastChild.textContent
brand.lastChild.replaceWith(caption)
const desktop=matchMedia('(min-width:991px)')
const shortcuts=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ \\':'Ctrl \\'
const compact={desktop:false,mobile:false}
for(const key in compact){
 try{compact[key]=localStorage.getItem('b4r.nav.'+key)==='compact'}catch{}
}
const mode=()=>desktop.matches?'desktop':'mobile'
let pending
function resizeMaps(){
 cancelAnimationFrame(pending)
 pending=requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))
}
function dismiss(){tip.hidden=true}
function sync(){
 dismiss()
 const closed=compact[mode()]
 document.body.classList.toggle('rail-compact',desktop.matches&&closed)
 document.body.classList.toggle('links-closed',!desktop.matches&&closed)
 rail.setAttribute('aria-expanded',String(!closed))
 rail.setAttribute('aria-label',desktop.matches?(closed?'Expand sidebar':'Collapse sidebar'):(closed?'Show navigation':'Hide navigation'))
 if(!desktop.matches&&closed&&header.querySelector('nav').contains(document.activeElement))rail.focus()
 resizeMaps()
}
rail.onclick=()=>{
 const key=mode()
 compact[key]=!compact[key]
 try{localStorage.setItem('b4r.nav.'+key,compact[key]?'compact':'open')}catch{}
 sync()
}
desktop.addEventListener('change',sync)
window.addEventListener('keydown',event=>{
 if(event.key==='Escape')dismiss()
 if(event.defaultPrevented||event.repeat||event.isComposing||!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||event.key!=='\\')return
 if(document.querySelector('dialog[open],#map-work.wide')||event.target.closest?.('input,textarea,select,[contenteditable]'))return
 event.preventDefault()
 rail.click()
})
document.querySelector('body > main').addEventListener('transitionend',event=>{
 if(event.target===event.currentTarget&&event.propertyName==='margin-left')resizeMaps()
})
function hint(item){
 if(!desktop.matches||(!compact.desktop&&item!==rail))return
 const box=item.getBoundingClientRect()
 tip.textContent=item===rail?rail.getAttribute('aria-label')+'   '+shortcuts:item.textContent.trim()
 tip.hidden=false
 tip.style.left=(header.getBoundingClientRect().right+8)+'px'
 tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-8,box.y+(box.height-tip.offsetHeight)/2))+'px'
}
for(const item of header.querySelectorAll('a,.tools button,#rail-toggle')){
 item.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')hint(item)})
 item.addEventListener('focus',()=>{if(item.matches(':focus-visible'))hint(item)})
 for(const type of ['pointerleave','blur','click'])item.addEventListener(type,dismiss)
}
header.addEventListener('scroll',dismiss,{passive:true})
window.addEventListener('resize',dismiss)
window.addEventListener('hashchange',dismiss)
sync()
