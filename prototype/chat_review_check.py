"""Exercise the model boundary with a fake response and no live provider."""
from playwright.sync_api import sync_playwright,expect
from layout_matrix_check import HOME,OUT
from accessibility_check import AXE,RUN
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=390,height=844),reduced_motion='reduce')
 calls=[];errors=[]
 def intercept(route):
  calls.append(route.request.post_data or '')
  route.fulfill(status=403,json={'error':'Stopped by local test'})
 p.route('**/api/ai/**',intercept)
 p.route('https://**',lambda r:r.abort())
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(HOME,wait_until='domcontentloaded')
 q=p.locator
 q('#ask').click()
 entry=q('#ns-input')
 expect(entry).to_be_focused(timeout=35000)
 expect(entry).to_have_attribute('data-agent-check','input')
 expect(q('#ns-send')).to_have_attribute('data-agent-check','send')
 p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
 review=q('#chat-review')
 entry.fill('FictionalPrivateDraft <b>test</b>')
 entry.press('Enter')
 expect(review).to_be_visible()
 expect(q('#review-text b')).to_have_count(0)
 expect(q('#review-edit')).to_be_focused()
 expect(q('#review-scope')).to_contain_text('OpenAI through the local gateway')
 expect(q('#review-send')).to_have_accessible_name('Allow once')
 expect(q('#review-edit')).to_have_accessible_name('Cancel and edit')
 assert not calls
 for w,h in [(320,568),(844,390),(1366,768),(390,844)]:
  p.set_viewport_size(dict(width=w,height=h))
  assert review.evaluate('d=>d.scrollWidth<=d.clientWidth+1')
  expect(q('#review-send')).to_be_in_viewport()
 p.keyboard.press('Escape')
 expect(entry).to_be_focused()
 expect(q('#review-text')).to_be_empty()
 q('#ns-send').click()
 q('#review-edit').click()
 expect(entry).to_have_value('FictionalPrivateDraft <b>test</b>')
 q('#ns-send').click()
 entry.evaluate("e=>e.value='ChangedDraft'")
 q('#review-send').click()
 expect(review).to_be_hidden()
 assert not calls
 entry.fill('How does the platform work?')
 q('#ns-send').click()
 p.screenshot(path=OUT/'chat-review.png')
 issues=p.evaluate(RUN)['violations']
 q('#review-send').click()
 p.wait_for_timeout(1500)
 assert any('How does the platform work?' in body for body in calls),len(calls)
 assert all('FictionalPrivateDraft' not in body and 'ChangedDraft' not in body for body in calls),len(calls)
 expect(q('#ns-newchat')).to_be_enabled()
 approved=len(calls)
 entry.fill('A second message needs new permission.')
 entry.press('Enter')
 expect(review).to_be_visible()
 expect(q('#review-edit')).to_be_focused()
 p.keyboard.press('Enter')
 expect(review).to_be_hidden()
 expect(entry).to_have_value('A second message needs new permission.')
 assert len(calls)==approved
 assert not issues and not errors,(issues,errors)
 print('PASS cancel, edit, stale draft rejection, explicit dispatch, mocked gateway, axe and four layouts')
 b.close()
