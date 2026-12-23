// Only public job facts. Comparison is independent of saved profile evidence.
import {element,button} from './lab.js'
const $=id=>document.getElementById(id)
const limit=3
export const experienceText=years=>years?(years[1]==null?years[0]+'+':years.join('–'))+' years':'Not listed'

export function installComparison({mark,saveButton,shortDate}){
 const selected=new Map(),tray=$('role-tray'),dialog=$('role-compare'),open=$('compare-jobs')
 function state(control){
  const on=selected.has(control.dataset.job)
  control.setAttribute('aria-pressed',String(on))
  control.textContent=on?'Selected':'Compare'
  control.disabled=!on&&selected.size===limit
  control.title=control.disabled?'Compare up to three jobs':on?'Remove from comparison':'Add to comparison'
 }
 function refresh(){
  const count=selected.size
  tray.hidden=!count
  open.disabled=count<2
  $('role-tray-status').textContent=count===1?'Select one more job':count+' jobs selected'
  const items=[]
  for(const row of selected.values()){
   const remove=button('',()=>{
    selected.delete(row.id);refresh()
    const first=$('role-tray-items').firstChild||document.querySelector('#home .select-job')
    first?.focus({preventScroll:true})
   })
   remove.title='Remove '+row.title+' at '+row.company
   remove.setAttribute('aria-label',remove.title)
   remove.append(mark(row),element('span',row.company));items.push(remove)
  }
  $('role-tray-items').replaceChildren(...items)
  for(const control of document.querySelectorAll('#home .select-job'))state(control)
 }
 function clear(){
  selected.clear();dialog.close();$('role-comparison').replaceChildren();refresh()
 }
 function prune(){
  for(const [id,row] of selected)if(row.until<=Date.now())selected.delete(id)
  refresh()
 }
 function toggle(row){
  const control=button('Compare',()=>{
   if(selected.has(row.id))selected.delete(row.id)
   else if(selected.size<limit&&row.until>Date.now())selected.set(row.id,row)
   refresh()
  },'select-job')
  control.dataset.job=row.id
  control.setAttribute('aria-description',row.title+' at '+row.company)
  state(control)
  return control
 }
 $('clear-tray').onclick=()=>{
  clear();document.querySelector('#home .select-job')?.focus({preventScroll:true})
 }
 window.addEventListener('b4r:clear-drafts',clear)
 open.onclick=()=>{
  prune()
  if(selected.size<2)return
  const jobs=[...selected.values()]
  const shared=jobs[0].tags.filter(skill=>jobs.every(row=>row.tags.includes(skill)))
  $('shared-skills').textContent=shared.length?'Listed by all: '+shared.join(', '):'No shared skill tags across these postings.'
  const columns=jobs.map(row=>{
   const panel=element('article',null,'compare-column')
   const brand=element('div',null,'listing-identity')
   brand.append(mark(row),element('span',row.company),saveButton(row))
   const facts=element('dl')
   for(const [label,value] of [['City',row.city],['Work format',row.mode],['Experience',experienceText(row.years)],
    ['Skills',row.tags.join(', ')],['Source',row.source],['Checked',shortDate(row.checked)]]){
    facts.append(element('dt',label),element('dd',value||'Not listed'))
   }
   const link=element('a','View opening ↗')
   link.href=row.url;link.target='_blank';link.rel='noopener noreferrer'
   link.setAttribute('aria-label','View opening for '+row.title+' at '+row.company)
   panel.append(brand,element('h3',row.title),facts,link)
   return panel
  })
  $('role-comparison').replaceChildren(...columns)
  dialog.showModal();dialog.scrollTop=0
 }
 return {toggle,prune}
}
