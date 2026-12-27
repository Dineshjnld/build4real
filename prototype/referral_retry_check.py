from playwright.sync_api import sync_playwright
from pathlib import Path
from uuid import UUID
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(reduced_motion="reduce")
 posts=[]
 def route(r):
  if r.request.method=="POST":
   if r.request.url.endswith('/api/workspace'):posts.append(r.request.post_data_json)
   return r.fulfill(status=503,json={"error":"test interruption"})
  if r.request.url.split('?')[0].endswith('/workspace.js'):
   return r.fulfill(content_type='text/javascript',body=Path(__file__).with_name('workspace.js').read_text(encoding='utf8')+"\nwindow.noteTest=()=>form('Test','Test',[['body','Message','text',500],['confirm','Review','checkbox']],{op:'referral_note',id:'11111111-2222-4333-8444-555555555555'},'Send message')")
  return r.continue_()
 p.route('**/*',route)
 def open_form():
  p.goto('http://127.0.0.1:8746/#messages',wait_until='domcontentloaded')
  p.wait_for_function('!!window.noteTest',timeout=8000)
  p.evaluate('window.noteTest()')
  assert not p.locator('#fields [name=confirm]').is_checked()
  p.locator('#fields [name=confirm]').check()
 def submit():
  p.locator('#fields [name=body]').fill('Synthetic private message')
  p.locator('#fields button.primary').click()
  p.wait_for_function("!document.querySelector('#fields button.primary').disabled",timeout=5000)
  return UUID(posts[-1]['requestId'])
 open_form()
 original=submit()
 assert submit()==original
 assert 'Synthetic private message' not in p.evaluate("JSON.stringify(sessionStorage)")
 p.reload(wait_until='domcontentloaded')
 open_form()
 fresh=p.get_by_label('Send as a new message instead')
 assert not fresh.is_checked()
 assert submit()==original
 fresh.check()
 second=submit()
 assert second!=original
 assert submit()==second
 p.evaluate("""async old=>{
   const notes=await import('/assets/referral-stream.js')
   const thread='11111111-2222-4333-8444-555555555555'
   notes.finishNote(thread,old)
   if(!notes.pendingNote(thread))throw Error('Late receipt cleared newer draft')
   notes.finishNote(thread,notes.pendingNote(thread))
   if(notes.pendingNote(thread))throw Error('Receipt did not clear pending draft')
 }""",str(original))
 assert submit()==second
 p.evaluate("window.dispatchEvent(new Event('b4r:clear-drafts'))")
 assert p.evaluate("sessionStorage.getItem('b4r.pending-referral-notes')") is None
 print('Passed reload retry, renewed consent, explicit new message, privacy and account reset')
 b.close()
