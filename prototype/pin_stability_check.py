"""Check the identity, focus and collision bounds of city pins after camera changes."""
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for width in (1366,375):
  p=b.new_page(viewport=dict(width=width,height=900),reduced_motion='reduce')
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://127.0.0.1:8746/')
  q=p.locator
  expect(q('#map-state')).to_contain_text('Project hubs',timeout=25000)
  q('#wide-view').click()
  q('#finder').fill('Knight21')
  expect(q('#suggested button')).to_have_count(1)
  pin=q('.hub-dot[title*="Kakinada"]')
  expect(pin.locator('span')).to_have_attribute('data-side',__import__('re').compile('east|west|north|south'))
  pin.focus()
  handle=pin.element_handle()
  before=pin.bounding_box()
  canvas=q('#atlas canvas').first.bounding_box()
  x,y=canvas['x']+canvas['width']*.35,canvas['y']+canvas['height']*.36
  p.mouse.move(x,y)
  p.mouse.down()
  p.mouse.move(x+18,y+12,steps=7)
  p.wait_for_timeout(200)
  p.mouse.up()
  p.wait_for_timeout(550)
  assert handle.evaluate('e=>e.isConnected && e.classList.contains("maplibregl-marker")')
  assert abs(pin.bounding_box()['x']-before['x'])>8
  pin.focus()
  p.set_viewport_size(dict(width=width-12,height=900))
  p.wait_for_timeout(500)
  expect(pin).to_be_focused()
  assert handle.evaluate('e=>e===document.activeElement')
  expect(pin.locator('span')).to_be_visible()
  assert p.evaluate("""()=>{
   const r=document.querySelector('.hub-dot span').getBoundingClientRect()
   const frame=document.querySelector('#atlas').getBoundingClientRect()
   return r.left>=frame.left&&r.right<=frame.right&&r.top>=frame.top&&r.bottom<=frame.bottom&&
    [...document.querySelectorAll('#map-state,#area-scan,#map-controls,.street-option,.maplibregl-ctrl,.hub-dot')].every(el=>{
     const b=el.getBoundingClientRect()
     return !b.width||!b.height||r.right<=b.left||r.left>=b.right||r.bottom<=b.top||r.top>=b.bottom
    })
  }""")
  pin.press('Enter')
  expect(q('#roles')).to_contain_text('App Developer')
  assert not errors,errors
  print(width,'PASS',flush=True)
  p.close()
 b.close()
