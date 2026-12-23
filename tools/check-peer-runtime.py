from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page()
 req=[]
 t.on('request',lambda r:req.append(r) if r.url.startswith('http://127.0.0.1:8747/') else None)
 t.goto('http://127.0.0.1:8746/#referrals',timeout=90000)
 print(t.evaluate("""async()=>{
 const {Engine}=await import('/runtime/engine.js')
 const {dispatchToolCall,consumeRemoteBudget}=await import('/runtime/runner.js')
 const {filterSlyData}=await import('/runtime/kernel.js')
 const assert=(ok,label)=>{if(!ok)throw Error(label)}
 const e=new Engine({originUrl:location.origin})
 await e.loadTop();e.byokKey='fictional-canary'; e.userRouter={baseUrl:'https://api.otari.ai/api/v1'}
 const peer='http://127.0.0.1:8747',entry={kind:'remote',url:peer+'/field_station',callerSpec:{}}
 let requests=[],decisions=[],allow=false,contact=0
 const ctx={baseOrigin:e.top.base,slyData:{secret:'demo',city:'Hyderabad'},trace:e.trace,requestConsent:i=>e.requestConsent(i),resolveRemote:async url=>{
  contact++
  const remote=await e.resolveRemote(url,[],null,e.top.manifest)
  assert(remote.llm.baseUrl===e.userRouter.baseUrl&&remote.llm.apiKey===e.byokKey,'router')
  remote.llm.chat=async()=>({content:'Fictional response',toolCalls:[]})
  return {invoke:(r,opts)=>{requests.push(r.sly_data);return remote.invoke(r,opts)}}
 }}
 const call=()=>dispatchToolCall(ctx,entry,{request:'Check fictional tasks'},null,[])
 await call();assert(!contact,'missing consent')
 e.onConsent=async i=>{decisions.push(i);return allow?'allow':'decline'}
 await call();assert(!contact,'deny')
 allow=true
 const result=await call()
 assert(result.text==='Fictional response','peer execution')
 assert(decisions.every(i=>i.peerOrigin===peer&&i.requestText.includes('fictional')),'consent origin & purpose')
 assert(!Object.keys(requests[0]).length,'private default')
 entry.callerSpec={allow:{to_downstream:{sly_data:['city']}}}
 await call();assert(JSON.stringify(requests[1])==='{"city":"Hyderabad"}','named data')
 assert(!Object.keys(filterSlyData(ctx.slyData,true)).length,'blanket allow')
 for(const [url,manifest,pattern] of [[peer+'/absent',e.top.manifest,/No published network/],[entry.url,{allowed_peers:[]},/Policy/]]){
  let bad=false;try{await e.resolveRemote(url,[],null,manifest)}catch(x){bad=pattern.test(x.message)}
  assert(bad,'exact name or hop policy')
 }
 const budget={remoteCalls:0,maxRemoteCalls:1,peerCalls:new Map(),maxCallsPerPeer:1,deadline:10}
 assert(consumeRemoteBudget(budget,'a',5)===null&&consumeRemoteBudget(budget,'b',6)&&consumeRemoteBudget(budget,'c',12),'budget')
 return 'PASS local network, scripted peer response, caller router, missing consent and denial, exact name and hop policy, default and named fields, budget'
}"""),flush=True)
 assert req and all('fictional-canary' not in str((r.url,r.all_headers(),r.post_data)) and 'cookie' not in r.all_headers() for r in req)
 print('PASS peer requests',len(req),'no visitor key or cookies')
