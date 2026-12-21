"""Opt-in live smoke test. Consumes a small number of OpenAI requests."""
from playwright.sync_api import sync_playwright
import sys
url='http://127.0.0.1:8746'
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 page=b.new_page()
 hits=[]
 def watch(r):
  if r.url.startswith(url+'/api/ai/'):
   hits.append(r.status)
   print('Model gateway',r.status,flush=True)
 page.on('response',watch)
 page.goto(url)
 page.wait_for_function('!!window.__nsweb')
 print('Server-side inference',page.evaluate('window.__nsweb.engine.publisherFundedLLM'))
 page.set_default_timeout(60000)
 result=page.evaluate("""async()=>{
 const e=window.__nsweb.engine
 const seen=[]
 const entry=Array.from(e.actions.entries.values())[0]
 const act=entry.execute
 entry.execute=(args,ctx)=>{seen.push([args.skill,args.minutes]);return act(args,ctx)}
 const answer=await e.run('I know Python. Find a sample task in at most 100 minutes. Give me the exact title and duration.')
 return {seen,correct:answer.toLowerCase().includes('seed exchange')&&answer.includes('90')&&!answer.includes('missing plot')}
 }""")
 print(result)
 assert result['correct'] and ['Python',100] in result['seen'] and hits and all(x==200 for x in hits)
 if '--peer' in sys.argv:
  page.click('#connect');page.click('#allow')
  page.wait_for_selector('#summarize:visible')
  page.on('dialog',lambda d:d.accept())
  page.click('#summarize')
  page.wait_for_function("document.querySelector('#status').textContent.includes('Agent summary')")
  result=page.inner_text('#status').lower()
  print('Grounding check',result[:300])
  assert 'rainfall' in result and '45' in result
  print('Live partner summary verified')
 b.close()
