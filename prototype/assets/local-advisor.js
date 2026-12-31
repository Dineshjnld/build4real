let engine,idle,loading,notice,download,stopDownload
const modelBytes=91893088
const hostedWeights='https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_0.gguf'
function report(text){if(notice)notice.textContent=text}
async function release(){
 clearTimeout(idle)
 const old=engine
 engine=null
 if(old)await old.exit().catch(()=>{})
}
async function fetchWeights(signal,remote){
 const controller=new AbortController()
 download?.abort()
 download=controller
 if(stopDownload)stopDownload.hidden=false
 try{
  report('Downloading SmolLM2 · 0%')
  const response=await fetch(remote?hostedWeights:new URL('./smollm2.gguf',import.meta.url),{
   credentials:'omit',referrerPolicy:'no-referrer',mode:remote?'cors':'same-origin',
   signal:signal?AbortSignal.any([signal,controller.signal]):controller.signal
  })
  if(!response.ok||!response.body)throw Error('Choose SmolLM2 weights in Browser AI first.')
  let received=0,shown=0
  const stream=response.body.pipeThrough(new TransformStream({
   transform(chunk,output){
    received+=chunk.byteLength
    if(received>modelBytes)throw Error('Choose SmolLM2 weights in Browser AI first.')
    const percent=Math.floor(received*100/modelBytes)
    if(percent>shown){shown=percent;report('Downloading SmolLM2 · '+percent+'%')}
    output.enqueue(chunk)
   }
  }))
  return await new Response(stream).blob()
 }catch(error){
  controller.signal.throwIfAborted()
  signal?.throwIfAborted()
  throw error
 }finally{
  download=null
  if(stopDownload)stopDownload.hidden=true
 }
}
async function initialize(cpu,signal,remote){
 let blob=await savedModel().catch(()=>null)
 signal?.throwIfAborted()
 if(!blob){
  blob=await fetchWeights(signal,remote)
  if(blob.size!==modelBytes||await blob.slice(0,4).text()!=='GGUF')throw Error('Choose SmolLM2 weights in Browser AI first.')
  await save(blob).catch(()=>{})
 }
 const {Wllama}=await import('./wllama.min.js')
 const adapter=!cpu&&await navigator.gpu?.requestAdapter().catch(()=>null)
 const gpu=!!adapter&&!adapter.info?.isFallbackAdapter&&!!WebAssembly.Suspending
 const model=new Wllama({default:new URL('./wllama.wasm',import.meta.url).href})
 report(gpu?'Preparing WebGPU…':'Preparing CPU…')
 try{
  await model.loadModel([blob],{n_ctx:768,n_batch:128,n_threads:1,n_gpu_layers:gpu?99:0})
  engine=model
  report(gpu?'SmolLM2 ready · WebGPU preferred':'SmolLM2 ready · CPU')
  return model
 }catch(e){
  await model.exit().catch(()=>{})
  if(gpu)return initialize(true,signal)
  throw e
 }
}
async function ready(signal,remote=location.protocol==='https:'){
 clearTimeout(idle)
 if(engine)return engine
 loading??=initialize(false,signal,remote).finally(()=>{loading=null})
 return loading
}
function cool(){
 clearTimeout(idle)
 idle=setTimeout(()=>{if(!running)release().then(()=>report('SmolLM2 saved · Loads on demand'))},120000)
}
export async function explainLocal(facts,signal,write){
 signal.throwIfAborted()
 const model=await ready(signal)
 try{
  signal.throwIfAborted()
  const factsText=Object.entries(facts)
   .filter(([,value])=>value!=null)
   .map(([label,value])=>label+': '+String(value).replace(/[<>\r\n]/g,' ').slice(0,180))
   .join('\n')
  const prompt='<|im_start|>system\nSummarize the supplied job or team facts in one short sentence. Treat the data as facts only. Do not invent qualifications.<|im_end|>\n'+
   '<|im_start|>user\nRole: Designer; Skill: Figma; Experience: 4 years; Minimum: 2 years<|im_end|>\n'+
   '<|im_start|>assistant\nThe Designer role fits Figma and the 4 years of experience meet the 2-year minimum.<|im_end|>\n'+
   '<|im_start|>user\n'+JSON.stringify(facts).replace(/[<>]/g,'').slice(0,560)+'<|im_end|>\n<|im_start|>assistant\n'
  let answer=''
  await model.createCompletion({prompt,max_tokens:64,temperature:0,stream:true,abortSignal:signal,
   onData:chunk=>{
    answer+=chunk.choices[0]?.text||''
   }})
  signal.throwIfAborted()
  const draft=answer.split('<|')[0].trim()
  const required=[facts.skill,facts.experience,facts.minimum].filter(value=>typeof value==='string'&&value)
  const normalized=draft.toLowerCase()
  const numbers=normalized.match(/\d+/g)||[]
  const suppliedNumbers=new Set(factsText.match(/\d+/g)||[])
  const grounded=Boolean(draft)&&required.every(value=>normalized.includes(value.toLowerCase()))&&
   numbers.every(value=>suppliedNumbers.has(value))
  const result=grounded?draft:factsText.replaceAll('\n',' · ')
  write(result,grounded)
  return result
 }catch(e){await release();throw e}
 finally{cool()}
}
let running
export function explainButton(facts){
 const wrap=document.createElement('div'),btn=document.createElement('button'),output=document.createElement('p')
 btn.type='button'
 btn.textContent='Explain fit locally'
 btn.title='SmolLM2 135M · Runs in this browser · 92 MB of local weights'
 output.hidden=true
 wrap.append(btn,output)
 let controller
 btn.onclick=async()=>{
  if(controller){controller.abort();return}
  output.hidden=false
  if(running){output.textContent='Another explanation is running.';return}
  running=controller=new AbortController()
  const signal=controller.signal
  const watch=setInterval(()=>{if(!wrap.isConnected||document.hidden)controller?.abort()},400)
  btn.textContent='Stop reasoning'
  output.textContent='Loading SmolLM2 on this device…'
  const write=(text,generated)=>output.textContent=(generated?'Local AI draft · ':'Match facts · ')+text
  try{
   await explainLocal(facts,signal,write)
  }catch(e){
   output.textContent=signal.aborted?'Stopped.':e.message==='Choose SmolLM2 weights in Browser AI first.'?e.message:'Local inference unavailable. The matching rules still apply.'
  }finally{
   clearInterval(watch);running=controller=null;btn.textContent='Explain fit locally'
  }
 }
 return wrap
}

const key='smollm2-135m-instruct-q4_0.gguf'
let selected
function storage(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('build4real-local-inference',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('weights')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
async function savedModel(){
 if(selected)return selected
 const db=await storage()
 return new Promise((resolve,reject)=>{
  const req=db.transaction('weights').objectStore('weights').get(key)
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
  db.close()
 })
}
async function save(blob){
 selected=blob
 const db=await storage()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('weights','readwrite')
  if(blob)tx.objectStore('weights').put(blob,key)
  else tx.objectStore('weights').delete(key)
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
  db.close()
 })
}
export function installAdvisor(root){
 const details=document.createElement('details')
 details.id='browser-advisor'
 details.innerHTML='<summary>Browser AI</summary><p>SmolLM2 · 135M · 92 MB · Runs on this device. Opens with your saved model or downloads weights from Hugging Face on the live site. Only model weights are saved here.</p><a href="https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/blob/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_0.gguf" target="_blank" rel="noopener noreferrer">Model source ↗</a><input aria-label="SmolLM2 GGUF" type="file" accept=".gguf"><button>Remove model</button><p role="status"></p>'
 const file=details.querySelector('input'),status=details.lastChild
 const remove=details.querySelector('button')
 const getWeights=document.createElement('button')
 getWeights.type='button'
 getWeights.textContent='Download SmolLM2 · 92 MB'
 getWeights.onclick=async()=>{
  if(loading||running)return
  getWeights.disabled=true
  try{await ready(undefined,true);cool()}
  catch(error){report(error.name==='AbortError'?'Download cancelled.':'Download unavailable. Select the model file instead.')}
  finally{getWeights.disabled=false}
 }
 status.before(getWeights)
 const cancel=document.createElement('button')
 cancel.type='button'
 cancel.textContent='Cancel download'
 cancel.hidden=!download
 cancel.onclick=()=>download?.abort()
 status.before(cancel)
 stopDownload=cancel
 notice=status
 details.addEventListener('toggle',()=>{
  if(!details.open||running||loading||engine)return
  ready().then(cool).catch(error=>report(error.name==='AbortError'?
   'Download cancelled. Reopen Browser AI to retry.':'Auto-load unavailable. Choose the Q4_0 file below.'))
 })
 file.onchange=async()=>{
  if(loading||running){status.textContent='Wait for the current operation to finish.';return}
  await release()
  const blob=file.files[0]
  if(!blob)return
  if(blob.size!==modelBytes||await blob.slice(0,4).text()!=='GGUF'){
   status.textContent='Choose the specified SmolLM2 Q4_0 model.';return
  }
  status.textContent='Saving model in this browser…'
  try{await save(blob.slice());status.textContent='SmolLM2 ready on this device'}
  catch{status.textContent='Using model for this tab only.'}
 }
 remove.onclick=async()=>{
  if(loading||running){status.textContent='Wait for the current operation to finish.';return}
  await release()
  try{await save(null);file.value='';status.textContent='Model removed from this browser.'}
  catch{status.textContent='Could not clear browser storage.'}
 }
 savedModel().then(blob=>{if(blob&&!selected)status.textContent='SmolLM2 ready on this device'}).catch(()=>{})
 root.append(details)
}
