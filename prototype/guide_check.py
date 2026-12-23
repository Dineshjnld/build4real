"""Exercise the real guidance UI without using microphones, speakers or model services."""
import re
from playwright.sync_api import sync_playwright,expect
from layout_matrix_check import HOME,OUT
from accessibility_check import AXE,RUN

mock="""class Input {
  start(){window.started++;window.session=this}
  abort(){window.aborted++}
}
window.started=0;window.aborted=0;window.spoken=[]
Object.defineProperty(window,'SpeechRecognition',{value:Input,configurable:true})
Object.defineProperty(window,'speechSynthesis',{value:{
 getVoices:()=>[{lang:'en-IN',localService:true}],
 speak:r=>{spoken.push(r.text)},cancel:()=>{}
},configurable:true})
Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}})"""
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce')
 p.add_init_script(mock)
 p.set_default_timeout(20000)
 p.set_default_navigation_timeout(50000)
 errors=[];calls=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/api/ai/**',lambda route:route.abort())
 p.on('request',lambda req:calls.append('outbound') if '/api/ai/' in req.url or req.url.startswith('https:') or (req.url.endswith('/workspace') and req.method=='POST') else None)
 q=p.locator
 orb=q('#guide-float');guide=q('#guide-panel');draft=q('#guide-text');record=q('#guide-record')
 p.goto(HOME+'#discover',wait_until='domcontentloaded')
 expect(q('#agents button')).to_have_count(3,timeout=25000)
 p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
 def verify(label):
  assert guide.evaluate("e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1&&b.y>=0&&b.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1}"),label
  p.screenshot(path=OUT/('guide-'+label+'.png'))
  issues=p.evaluate(RUN)['violations']
  assert not issues,issues
 orb.click()
 expect(q('#guide-heading')).to_have_text('Map scout')
 verify('map')
 q('#guide-actions button').first.click()
 expect(draft).to_have_value(re.compile('^Compare '))
 q('#guide-pass').click()
 expect(q('#ns-input')).to_be_focused()
 expect(q('#ns-send')).to_have_text('Compare cities')
 assert not calls,calls
 q('#guide-resume').click()
 expect(guide).to_be_visible()
 q('#guide-voice').click()
 assert p.evaluate('started')==0
 record.click()
 p.evaluate("session.onresult({results:[[{transcript:'Find online hackathons'}]]})")
 expect(draft).to_have_value('Find online hackathons')
 q('#guide-speak').click()
 assert p.evaluate('spoken.length')==1
 record.click()
 q('#guide-close').click()
 p.evaluate("session.onresult({results:[[{transcript:'ignore late event'}]]})")
 assert p.evaluate('aborted')==2
 for screen,name in [('opportunities','Event finder'),('projects','Project partner'),('builders','Team finder'),('startups','Career scout'),('workspace','Referral guide')]:
  if q('#primary-links a[href="#'+screen+'"]').count():
   q('#primary-links a[href="#'+screen+'"]').click()
  else:
   q('#more-trigger').click()
   q('#more-views a[href="#'+screen+'"]').click()
  expect(q('body')).to_have_attribute('data-screen',screen)
  orb.click()
  expect(q('#guide-heading')).to_have_text(name)
  expect(draft).to_have_value('Find online hackathons')
  p.keyboard.press('Escape')
  expect(guide).to_be_hidden()
 box=orb.bounding_box()
 p.mouse.move(box['x']+22,box['y']+22)
 p.mouse.down();p.mouse.move(672,340,steps=10);p.mouse.up()
 assert 620<orb.bounding_box()['x']<675
 expect(guide).to_be_hidden()
 orb.click()
 q('#guide-pass').click()
 expect(q('#guide-note')).to_contain_text('already has a draft')
 q('#guide-pass').click()
 expect(q('#ns-input')).to_have_value('Find online hackathons')
 expect(q('#ns-send')).to_have_text('Search locally')
 q('#guide-resume').click()
 expect(draft).to_have_value(re.compile('^Compare '))
 q('#guide-dock').click()
 q('#guide-position').select_option('right')
 q('#guide-dock').click()
 q('#guide-voice').click()
 verify('workspace')
 record.click()
 p.screenshot(path=OUT/'guide-listening-test.png')
 p.evaluate("session.onerror({error:'not-allowed'})")
 expect(q('#guide-note')).to_contain_text('denied')
 for width,height in [(390,844),(320,568),(844,390),(768,1024)]:
  p.set_viewport_size(dict(width=width,height=height))
  p.wait_for_timeout(120)
  verify(str(width))
 q('#guide-dock').click()
 q('#guide-position').select_option('quiet')
 expect(orb).to_be_hidden()
 q('#ask').click()
 q('#guide-resume').click()
 expect(guide).to_be_visible()
 draft.fill('synthetic draft for owner A')
 choice=q('#guide-actions button').first
 choice.click()
 expect(draft).to_have_value('synthetic draft for owner A')
 assert not guide.evaluate("e=>e.innerHTML.includes('synthetic draft for owner A')")
 p.evaluate("window.dispatchEvent(new Event('b4r:clear-drafts'))")
 expect(guide).to_be_hidden()
 orb.click()
 expect(draft).to_have_value('')
 assert not calls and not errors,(calls,errors)
 print('PASS six guide contexts, draft transfer and swap, drag, minimize, four sizes, axe, speech mocks, permission denial, no AI or write requests')
 b.close()
