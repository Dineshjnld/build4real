"""Capture the seven original routes and added workspace tools at five breakpoints."""
import json,sys,time
from functools import partial
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Server(SimpleHTTPRequestHandler):
    extensions_map={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'}
    def log_message(self,*a):pass
def capture(mode):
    qa=Path('output/qa')
    folder=qa/mode
    folder.mkdir(exist_ok=True,parents=True)
    directory=qa/'baseline/site' if mode=='before' else 'dist'
    pages='discover opportunities projects referrals startups builders workspace'.split()
    if mode!='before':pages+='mission studio playground knowledge'.split()
    axe=qa/'node_modules/axe-core/axe.min.js'
    errors=[]
    report={}
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Server,directory=directory)) as server,sync_playwright() as pl:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pl.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=browser.new_page(reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)[:175]))
        page.set_default_timeout(12000)
        base='http://127.0.0.1:'+str(server.server_port)+'/#'
        page.goto(base+'discover',wait_until='domcontentloaded')
        page.wait_for_function("document.querySelector('#finder-count').textContent.includes('company locations')")
        for width,height in [(1440,900),(390,844),(1280,800),(768,1024),(1920,1080)]:
            page.set_viewport_size(dict(width=width,height=height))
            for route in pages:
                start=time.perf_counter()
                page.goto(base+route,wait_until='domcontentloaded')
                page.wait_for_selector('body[data-screen="'+route+'"]')
                if route!='discover':page.wait_for_function("!document.querySelector('#content[aria-busy]')")
                key=f'{width}-{route}'
                info=report[key]={'route_ms':round((time.perf_counter()-start)*1000)}
                page.evaluate("window.scrollTo(0,0)")
                page.wait_for_timeout(260)
                page.screenshot(path=folder/(key+'.png'),animations='disabled')
                info['overflow']=page.evaluate("document.documentElement.scrollWidth-innerWidth")
                if width in [1440,390] and axe.exists():
                    if not page.evaluate('!!window.axe'):page.add_script_tag(path=str(axe))
                    info['axe']=page.evaluate("""async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target])""")
                print(key,info['overflow'],flush=True)
                (folder/'report.json').write_text(json.dumps(dict(pages=report,errors=errors),indent=2))
        browser.close()
        server.shutdown()
if __name__=='__main__':capture(sys.argv[1])
