from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,sys,time,os
os.chdir(Path(__file__).parent)
peer='http://127.0.0.1:8747'
home='http://127.0.0.1:8746'
from serve import Handler,ThreadingHTTPServer
from threading import Thread
class Quiet(Handler):
 def log_message(self,*a):pass
with ThreadingHTTPServer(('127.0.0.1',8746),Quiet) as server,sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(channel='chrome')
 station=subprocess.Popen(['partner/target/debug/fieldstation'+('.exe' if sys.platform=='win32' else '')])
 try:
  page=b.new_page()
  page.set_default_timeout(8000)
  reqs=[]
  page.on('request',lambda r:reqs.append(r) if r.url.startswith(peer) else None)
  page.on('console',lambda m:print(m.text[:220]) if m.type in ['warning','error'] else None)
  page.goto(home)
  page.wait_for_function('!!window.__nsweb')
  assert station.poll() is None
  page.click('#connect');page.click('#deny')
  assert not reqs
  page.click('#filter-button')
  page.select_option('#skill','Python')
  page.click('#connect');page.click('#allow')
  page.wait_for_selector('#visit:visible')
  print([r.url for r in reqs]);assert {r.url for r in reqs}=={peer+'/tasks',peer+'/links.json',peer+'/agent-manifest.json',peer+'/field_station.network.json'}
  assert all(r.method=='GET' and not {'cookie','authorization','referer'}.intersection(r.all_headers()) for r in reqs)
  assert 'rainfall' in page.inner_text('#panel')
  page.on('dialog',lambda dialog:dialog.accept())
  page.evaluate("""()=>{
   const e=window.__nsweb.engine
   e.byokKey='synthetic-test-only'
   const resolve=e.resolveRemote.bind(e)
   e.resolveRemote=async(...args)=>{
    const session=await resolve(...args)
    session.llm.chat=async({messages})=>{
     const prompt=JSON.stringify(messages)
     if(!prompt.includes('rainfall')||!prompt.includes('Summarize available tasks'))throw Error('Missing public evidence')
     return {content:'Scripted response for task 101',toolCalls:[]}
    }
    return session
   }
  }""")
  page.click('#summarize')
  page.wait_for_selector('text=Scripted response for task 101')
  print('PASS: official peer session invoked with scripted model')
  other=b.new_page()
  other.goto(peer)
  other.locator('button').first.click()
  other.wait_for_selector('text=Reopen task')
  page.click('#save')
  page.wait_for_selector('text=This task changed or was claimed')
  assert '(0)' in page.inner_text('#show') and 'seed exchange' in page.inner_text('#panel')
  other.locator('button').first.click()
  other.wait_for_selector('text=Reopen task',state='hidden')
  page.click('#refresh')
  page.get_by_text('Flag missing rainfall readings',exact=True).first.click()
  page.click('#save')
  page.wait_for_selector('text=Availability checked')
  assert '(1)' in page.inner_text('#show')
  page.click('#connect')
  assert '(0)' in page.inner_text('#show') and 'rainfall' not in page.inner_text('#list')
  station.terminate();station.wait()
  page.click('#connect');page.click('#allow')
  page.wait_for_selector('text=Field Station unavailable')
  assert page.locator('#list button').count()==2
  print('PASS: denial, named peer graph, public reads, second-tab race, refreshed save, disconnect, offline fallback')
 finally:
  b.close()
  if station.poll() is None:station.terminate()
  station.wait()
  server.shutdown()


