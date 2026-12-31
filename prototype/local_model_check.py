from playwright.sync_api import sync_playwright,expect
import os
import sys
from pathlib import Path
base = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8746').rstrip('/')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page()
    if os.environ.get('B4R_TEST_CPU') == '1':
        page.add_init_script("Object.defineProperty(navigator, 'gpu', {value: undefined})")
    page.on('pageerror',lambda e:print('error',str(e)[:160],flush=True))
    page.on("console",lambda m:print(ascii(m.text[:170]),flush=True) if m.type in ("error","warning") else None)
    page.goto(base+'/#workspace',wait_until='domcontentloaded')
    picker=page.locator('#browser-advisor input[type=file]')
    picker.set_input_files(str(Path(os.environ['LOCALAPPDATA'])/'Build4Real/models/smollm2.gguf'),timeout=60000)
    page.wait_for_timeout(3500)
    print(ascii(page.locator('#browser-advisor [role=status]').text_content()),page.evaluate('navigator.storage.estimate()'),flush=True)
    expect(page.locator('#browser-advisor [role=status]')).to_contain_text('SmolLM2 ready',timeout=30000)
    print('Model stored',flush=True)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#browser-advisor [role=status]')).to_contain_text('SmolLM2 ready',timeout=60000)
    page.context.set_offline(False)
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/assets/') and r.request.method=='GET' else r.abort())
    result=page.evaluate("""async()=>{
      const {explainLocal}=await import('/assets/local-advisor.js')
      let generated
      const result=await explainLocal({role:'Mobile app developer',skill:'Flutter',experience:'3 years',minimum:'2 years'},new AbortController().signal,(_,flag)=>{generated=flag})
      return [result,generated]
    }""")
    answer,generated=result
    print('Model draft' if generated else 'Facts fallback',ascii(answer[:260]),flush=True)
    assert 'Flutter' in answer and '3 years' in answer and '2 years' in answer and 'Figma' not in answer, answer
    browser.close()
