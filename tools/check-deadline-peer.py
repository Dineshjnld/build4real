"""Run the actual published Deadline Desk graph in a browser with scripted model choices."""
import argparse
from contextlib import nullcontext
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
from check_wwaw import preview

peer = 'https://deadline-desk-agent.pages.dev'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--base", help="Deployed HTTPS origin. Defaults to the local static export.")
args = parser.parse_args()
target = nullcontext(args.base.rstrip("/") + "/") if args.base else preview()
with target as base, sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(service_workers='block')
    calls = []
    page.on('request', lambda r: calls.append(r) if r.url.startswith(peer+'/') else None)
    page.goto(base+'runtime/index.js', wait_until='domcontentloaded')
    print(datetime.now(timezone.utc).isoformat(), browser.version, base, flush=True)
    result = page.evaluate("""async peer => {
      const {Engine}=await import('/runtime/engine.js');
      const {dispatchToolCall}=await import('/runtime/runner.js');
      const engine=new Engine({originUrl:location.origin, byokKey:'fictional-canary'});
      await engine.loadTop();
      let allowed=false, contacted=false, steps=0, receipt;
      engine.onConsent=info=>{
        if(info.peerOrigin!==peer) throw Error("unexpected origin");
        return allowed?'allow':'decline';
      };
      const {base,network,manifest}=engine.top;
      const ctx=engine._makeCtx({network,base,manifest,llm:engine.top.llm,slyData:{private:'hidden-canary'},chain:[]});
      const resolve=ctx.resolveRemote;
      ctx.resolveRemote=async (...args)=>{
        contacted=true;
        const remote=await resolve(...args);
        if(remote.network.name!=='deadline_desk'||remote.llm.apiKey!==engine.byokKey||remote.llm.baseUrl!==engine.userRouter.baseUrl) throw Error('peer or routing');
        remote.llm.chat=async ({messages,tools})=>{
          if(!steps++){
            if(!tools.some(t=>t.function.name==='website_find_calls')) throw Error('missing tool '+JSON.stringify(tools.map(t=>t.function.name))+JSON.stringify(engine.actions.discoveryIssues));
            return {content:'',toolCalls:[{id:'read1',type:'function',function:{name:'website_find_calls',arguments:'{}'}}]};
          }
          receipt=messages.at(-1).content;
          return {content:'Scripted end',toolCalls:[]};
        };
        return {invoke:(r,opts)=>{
          if(Object.keys(r.sly_data).length)throw Error('private context');
          return remote.invoke(r,opts);
        }};
      };
      const call=()=>dispatchToolCall(ctx,{kind:'link',reference:'hackathon_board',callerSpec:{}},{request:'Read public contest listings'},null,[]);
      await call();
      if(contacted || performance.getEntriesByType('resource').some(e=>e.name.startsWith(peer+'/')))throw Error('consent');
      allowed=true;
      await call();
      if(steps!==2||!receipt) throw Error('missing receipt');
      const {action,status,result}=JSON.parse(receipt);
      if(action!==peer+'/deadline_desk#find_calls'||status!=='succeeded'||result?.ok!==true||!Array.isArray(result.calls))throw Error('peer read failed');
      return {action,status,count:result.count,example:result.calls[0]?.title};
    }""",peer)
    print('Scripted model choices, live peer and read-only action',result,flush=True)
    assert calls and all('fictional-canary' not in str((r.url,r.all_headers(),r.post_data)) and 'hidden-canary' not in str((r.url,r.all_headers(),r.post_data)) for r in calls)
    print('Peer requests',len(calls),'no key or private context',flush=True)
    browser.close()
