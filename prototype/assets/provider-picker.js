// Keep provider metadata, model validation, OAuth and storage in the reference runtime.
import {API_KEY_PROVIDERS,providerForApiKey} from '../runtime/ui.js'

export function setupProviderPicker(root){
 const get=id=>root.querySelector('#ns-'+id)
 const key=get('key'),router=get('router'),model=get('model'),profile=get('profile')
 const name=get('profile-name'),help=root.querySelector('.ns-key-help')
 const grid=document.createElement('div'),label=document.createElement('label')
 const picker=document.createElement('select'),note=document.createElement('p')
 const create=document.createElement('a')
 grid.className='provider-grid'
 picker.id='provider-choice'
 picker.add(new Option('Choose provider',''))
 for(const p of API_KEY_PROVIDERS){
  picker.add(new Option(p.name==='Google AI Studio'?'Google Gemini':p.name,p.name))
 }
 label.append('Model provider',picker)
 note.className='provider-note'
 note.setAttribute('role','status')
 key.setAttribute('aria-describedby','provider-destination')
 note.id='provider-destination'
 create.target='_blank'
 create.rel='noopener noreferrer'
 create.textContent='Get a key ↗'
 const field=key.closest('label')
 // The old key-creation links navigate away. Keep the selected provider's link separate.
 help.remove()
 profile.closest('label').before(grid)
 grid.append(label,model.closest('label'))
 field.after(note)
 router.readOnly=true
 get('model-label').textContent='Model'
 const selected=()=>API_KEY_PROVIDERS.find(p=>p.name===picker.value)
 const describe=(warning='')=>{
  const p=selected()
  note.classList.toggle('warning',Boolean(warning))
  note.textContent=warning||(!p?'Select a provider or paste a recognizable key.':
   'Saving sends your key to '+new URL(p.router).hostname+' and stores it in this browser.')
  if(p&&!warning){
   create.href=p.keyUrl
   note.append(' ',create)
  }
 }
 const sync=()=>{
  const current=API_KEY_PROVIDERS.find(p=>p.router===router.value.trim())
  picker.value=key.value.trim()&&current?current.name:''
  if(!picker.value&&!key.value.trim())model.value=''
  describe()
 }
 const choose=p=>{
  profile.value=''
  router.value=p?.router||''
  model.value=p?.model||''
  name.value=p?.name||''
  router.dispatchEvent(new Event('input'))
  describe()
 }
 picker.addEventListener('change',()=>{
  // Never carry a pasted or previously saved key to a different endpoint.
  key.value=''
  key.dispatchEvent(new Event('input',{bubbles:true}))
  choose(selected())
 })
 // Preserve an explicit model override when the runtime recognizes the key.
 let draft
 key.addEventListener('input',()=>{
  draft={provider:selected(),model:model.value}
 },true)
 key.addEventListener('input',()=>{
  const known=providerForApiKey(key.value.trim())
  const p=draft.provider
  if(p&&known&&known!==p){
   key.value=''
   choose(p)
   describe('This looks like a '+known.name+' key. Select that provider or use a '+p.name+' key.')
   return
  }
  if(p){
   router.value=p.router
   model.value=draft.model
   name.value=p.name
  }else if(known){
   picker.value=known.name
   choose(known)
  }
  describe()
 })
 const checkDestination=event=>{
  const p=selected(),known=providerForApiKey(key.value.trim())
  if(p&&(!known||known===p)&&router.value.trim()===p.router&&key.value.trim()&&model.value.trim())return
  event.preventDefault()
  event.stopImmediatePropagation()
  const target=!p?picker:!key.value.trim()?key:!model.value.trim()?model:picker
  describe(target===key?'Paste your API key.':target===model?'Enter a model your account supports.':'Choose the provider that issued your key.')
  target.focus()
 }
 for(const id of ['apply','save-profile'])get(id).addEventListener('click',checkDestination,true)
 profile.addEventListener('change',sync)
 get('delete-profile').addEventListener('click',sync)
 sync()
}
