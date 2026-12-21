"""Guest route checks. Extract package/axe.min.js from axe-core 4.10.3
under research/checks first. Run with the local development server active.
"""
import argparse
import hashlib
import json
from playwright.sync_api import sync_playwright
from layout_matrix_check import HOME, CHECK, SIZES, SCREENS, OUT

AXE = OUT / 'checks/package/axe.min.js'
HASH = '880970c081707360e64f34cea25ff91892f5bc95675b0776925b9709dd8a68bb'
SCAN = """async () => {
 // Avoid axe re-fetching relative @imports from the document root.
 // All CSS here is same-origin and already available through CSSOM.
 const result=await axe.run(document,{preload:false,runOnly:{type:'tag',
 values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
 return {passes:result.passes.length,review:result.incomplete.map(x=>({
 rule:x.id,count:x.nodes.length,examples:x.nodes.slice(0,5).map(n=>[n.target,n.failureSummary])})),
 issues:result.violations.map(v=>({rule:v.id,count:v.nodes.length,
 examples:v.nodes.map(n=>[n.target,n.failureSummary])}))}
}"""


def audit(pw, tag, widths, screens, dark=False):
    if hashlib.sha256(AXE.read_bytes()).hexdigest() != HASH:
        raise ValueError("Unexpected axe-core build")
    folder = OUT / tag
    folder.mkdir(exist_ok=True)
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(reduced_motion='reduce',viewport=dict(width=1366,height=768))
    if dark:
        page.add_init_script("localStorage.setItem('b4r.workspace.theme','dark')")
    report = dict(errors=[], views={}, axe='4.10.3',dark=dark)
    errors = report['errors']
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.location.get('url','').split('?')[0]+' '+m.text) if m.type=='error' else None)
    try:
        page.goto(HOME + '#' + screens[0], wait_until='domcontentloaded')
        page.evaluate(AXE.read_text(encoding='utf8') + '\n;void 0;')
        for screen in screens:
            page.evaluate('s=>{location.hash=s}',screen)
            page.wait_for_selector(f'body[data-screen="{screen}"]')
            if screen=='discover':
                page.wait_for_selector('#atlas .hub-dot,#atlas .hub-cluster')
            else:
                page.wait_for_selector('#content > *:visible')
            page.evaluate('document.fonts.ready')
            for w,h in SIZES:
                if w not in widths:
                    continue
                name=f'{screen}-{w}'
                page.set_viewport_size(dict(width=w,height=h))
                page.evaluate('scrollTo(0,0)')
                page.wait_for_timeout(350 if screen=='discover' else 150)
                view=page.evaluate(CHECK)
                report['views'][name]=view
                page.screenshot(path=folder/(name+'.png'),animations='disabled')
                if w in (390,1366):
                    view.update(page.evaluate(SCAN))
                print(name,view['bad'],view['small'],[i['rule'] for i in view.get('issues',[])],flush=True)
        report['startupMs']=page.evaluate("""()=>({
            ...Object.fromEntries(performance.getEntriesByType('paint').map(p=>[p.name,Math.round(p.startTime)])),
            domReady:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)
        })""")
    finally:
        (folder/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8')
        browser.close()
    print(report['startupMs'],errors)
    if errors or any(v['bad'] or v['small'] or v.get('issues') for v in report['views'].values()):
        raise SystemExit(1)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--tag',default='design')
    parser.add_argument('--widths',type=int,nargs='+',default=[360,390,768,1024,1366,1440,1920])
    parser.add_argument('--screens',nargs='+',default=SCREENS)
    parser.add_argument('--dark',action='store_true')
    args=parser.parse_args()
    with sync_playwright() as pw:
        audit(pw,args.tag,args.widths,args.screens,args.dark)
