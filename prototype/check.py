from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class Handler(SimpleHTTPRequestHandler):
 extensions_map={".js":"text/javascript",".mjs":"text/javascript"}
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 page=b.new_page()
 page.on('response',lambda r: print('HTTP',r.status,r.url) if r.status>=400 else None)
 page.on('pageerror',lambda err: print(err))
 page.on('console',lambda msg: print(msg.text[:260]) if msg.type=='error' else None)
 page.goto('http://127.0.0.1:'+str(server.server_port)+'/#discover')
 print(page.evaluate("""async()=>{
 const {loadFit,jsFit,encode}=await import('./fit.js')
 const {match,tasks,enableBatch}=await import('./board.js')
 const wasm=await loadFit(await (await fetch('./fit.wasm')).arrayBuffer())
 if(!await enableBatch())throw Error('Wasm unavailable')
 const rows=Array.from({length:100000},(_,i)=>tasks[i%6])
 const packed=encode(rows)
 const before=match(['Rust'],120,rows)
 if(before.length!==16667||!before.every(x=>x.id===4))throw Error('batch mismatch')
 function time(fn){
   const samples=[]
   for(let i=0;i<25;i++){
    const t=performance.now()
    const out=fn()
    if(out.length!==100000)throw Error('output length')
    if(i>=4)samples.push(performance.now()-t)
   }
   return samples.sort((a,b)=>a-b)[10]
 }
 return [wasm,jsFit,jsFit,wasm].map(fn=>({name:fn===jsFit?'JS':'Wasm',packed:time(()=>fn(packed,3,120)),withPacking:time(()=>fn(encode(rows),3,120))}))
 }"""))
 page.click('#filter-button')
 page.select_option('#skill','Python')
 assert page.locator('#list button').count()==2
 page.click('#save')
 page.click('#claim')
 assert 'missing plot' in page.inner_text('#panel')
 assert '(0)' in page.inner_text('#show')
 assert page.evaluate("""async()=>{const {shortlist}=await import('./site-actions.js')
 return shortlist({skill:'Python',minutes:120}).tasks.map(x=>x.id)}""")==[3]
 page.click('#save')
 page.click('#show')
 assert 'missing plot' in page.inner_text('#saved')
 page.keyboard.press('Escape')
 page.evaluate("""async()=>{const {tasks}=await import('./board.js')
 tasks[2].title='<b id="test-unsafe">text</b>'
 document.querySelector('#skill').dispatchEvent(new Event('change'))}""")
 assert page.locator('#test-unsafe').count()==0 and '<b id=' in page.inner_text('#panel')
 page.set_viewport_size({'width':375,'height':780})
 assert page.evaluate('document.body.scrollWidth<=innerWidth')
 page.click('#ask')
 page.wait_for_function("document.getElementById('ready').textContent.length>0",timeout=10000)
 print(page.inner_text('#ready'),page.inner_text('#agent-app')[:260])
 assert page.evaluate('!!window.__nsweb')
 result=page.evaluate("""async()=>{
 const a=window.__nsweb.engine.actions
 const entries=[...a.entries.values()]
 if(entries.length!==1||entries[0].effect!=='read')throw Error('Unexpected privileges')
 const action=entries[0].ref
 const args={skill:'Python',minutes:120}
 const plan=a.prepare({kind:'action',action,arguments:args})
 if(await a.execute(plan,async()=>false,'denied')!==null)throw Error('Approval bypass')
 const [receipt]=await a.execute(plan,async()=>true,'test')
 return [receipt.status,receipt.result.tasks.map(t=>t.id)]
 }""")
 assert result==['succeeded',[3]],result
 print('Runtime action allowed and denied paths passed')
 print('PASS')
 b.close()
server.shutdown()

