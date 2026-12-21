// The caller only receives bounded plain text. No PDF pages, images, forms,
// attachments, actions or document-supplied links are opened by the interface.
export async function readResume(file,signal){
 if(/\.(txt|md)$/i.test(file.name)&&file.size<=262144)return file.text()
 if(!/\.pdf$/i.test(file.name)||file.size>4*1024*1024)throw Error('format')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')throw Error('format')
 signal.throwIfAborted()
 const {getDocument,PDFWorker}=await import('./pdfjs/pdf.min.mjs')
 signal.throwIfAborted()
 const port=new Worker(new URL('./pdfjs/pdf.worker.min.mjs',import.meta.url),{type:'module'})
 let worker,loading,stop,timer
 const interrupted=new Promise((_,reject)=>{
  stop=()=>reject(Error('cancelled'))
  signal.addEventListener('abort',stop,{once:true})
  port.addEventListener('error',stop,{once:true})
  timer=setTimeout(stop,15000)
 })
 try{
  worker=PDFWorker.create({port,verbosity:0})
  loading=getDocument({worker,data:bytes,verbosity:0,enableXfa:false,disableAutoFetch:true,disableRange:true,
   disableStream:true,useWorkerFetch:false,useSystemFonts:false,useWasm:false,disableFontFace:true,stopAtErrors:true})
  const task=async()=>{
   const doc=await loading.promise
   if(doc.numPages>10)throw Error('length')
   let text=''
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i)
    const reader=page.streamTextContent().getReader()
    for(;;){
     const {done,value}=await reader.read()
     if(done)break
     for(const item of value.items){
      if(typeof item.str!=='string')continue
      text+=item.str+(item.hasEOL?'\n':'')
      if(text.length>262144)throw Error('length')
     }
    }
    text+='\n'
    page.cleanup()
   }
   return text
  }
  return await Promise.race([task(),interrupted])
 }finally{
  clearTimeout(timer)
  signal.removeEventListener('abort',stop)
  port.removeEventListener('error',stop)
  loading?.destroy().catch(()=>{})
  worker?.destroy()
  port.terminate()
 }
}
