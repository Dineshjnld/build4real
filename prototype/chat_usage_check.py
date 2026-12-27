"""Exercise the actual browser stream parser without sending data to a provider."""
import json
from playwright.sync_api import sync_playwright,expect
from layout_matrix_check import HOME,OUT
from accessibility_check import RUN,AXE
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(reduced_motion='reduce',viewport=dict(width=1366,height=820))
 calls=[];errors=[]
 def fake(route):
  calls.append(1)
  if len(calls)>1:
   route.fulfill(status=403,json={'error':'test failure'})
   return
  chunks=[dict(model='test-model',choices=[dict(delta=dict(content='Test response'),finish_reason='stop')]),
          dict(model='test-model',choices=[],usage=dict(prompt_tokens=123,completion_tokens=17))]
  body=''.join('data: '+json.dumps(c)+'\n\n' for c in chunks)+'data: [DONE]\n\n'
  route.fulfill(content_type='text/event-stream',body=body)
 p.route('**/api/ai/**',fake)
 p.route('https://**',lambda r:r.abort())
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(HOME+'#workspace',wait_until='domcontentloaded')
 q=p.locator
 p.get_by_role('button',name='Runs',exact=True).click()
 meter=q('.chat-usage')
 expect(meter).to_contain_text('No provider calls recorded')
 for i in [1,2]:
  q('#ask').click()
  q('#ns-input').fill('SyntheticPrompt'+str(i))
  q('#ns-send').click()
  q('#review-send').click()
  expect(meter).to_contain_text('1 of '+str(i)+' calls reported tokens',timeout=20000)
  expect(q('#ns-newchat')).to_be_enabled()
  p.keyboard.press('Escape')
 expect(meter).to_contain_text('1 failed')
 expect(meter).not_to_contain_text('SyntheticPrompt')
 assert meter.locator('.usage-counts strong').all_text_contents()[:3]==['2','123','17']
 q('.scout-switch [data-view=messages]').click()
 events=q('.runtime-transfers')
 expect(events).to_contain_text('Completed')
 expect(events).to_contain_text('Failed')
 expect(events).not_to_contain_text('SyntheticPrompt')
 expect(events).not_to_contain_text('Test response')
 expect(events).not_to_contain_text('test-model')
 expect(q('.network-tree [data-agent=navigator]')).to_be_visible()
 p.screenshot(path=OUT/'test-stream.png')
 q('.scout-switch [data-view=runs]').click()
 p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
 for w,h in [(1366,820),(390,844),(320,568)]:
  p.set_viewport_size(dict(width=w,height=h))
  meter.scroll_into_view_if_needed()
  assert meter.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth')
  p.screenshot(path=OUT/f'chat-usage-{w}.png')
  issues=p.evaluate(RUN)['violations']
  assert not issues,issues
 q('#ask').click()
 q('#ns-newchat').click()
 expect(meter).to_contain_text('No provider calls recorded')
 p.keyboard.press('Escape')
 q('.scout-switch [data-view=messages]').click()
 expect(events).to_contain_text('No chat traffic yet')
 assert not errors and len(calls)==2,errors
 print('PASS streamed usage, missing usage, error, privacy, reset, axe and three sizes')
 b.close()
