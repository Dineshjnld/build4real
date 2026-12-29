from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=False)
 t=b.new_page()
 t.on('console',lambda m:print(ascii(m.text[:200]),flush=True) if m.type=='error' or any(x in m.text.lower() for x in ['offload','webgpu','gpu0']) else None)
 t.on('pageerror',lambda e:print(ascii(str(e)[:180]),flush=True))
 t.goto('http://127.0.0.1:8746/#workspace',wait_until='domcontentloaded')
 t.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:8746/') and r.request.method=='GET' else r.abort())
 print(ascii(t.evaluate("""async()=>{
 const {explainLocal}=await import('/assets/local-advisor.js')
 let results=[]
 for(const skill of ['Flutter','React']){
 const start=performance.now()
 const answer=await explainLocal({role:'App developer',skill,years:3,minimum:2},new AbortController().signal,()=>{})
 if(answer.length<12)throw Error('empty response')
 results.push([Math.round(performance.now()-start),answer])
 }
 return results
 }""")),flush=True)
 b.close()
