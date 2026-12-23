"""Audit application routes at laptop, tablet and phone breakpoints."""
from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

OUT=Path(__file__).resolve().parents[1]/'research'
HOME='http://127.0.0.1:8746/'
VIEWS={
    'home':'#explore-grid article', 'discover':'#agents button',
    'opportunities':'#content .ref-modes', 'projects':'#content > *:visible',
    'referrals':'#content .rh-mode, #content .ref-modes', 'startups':'#hiring-search',
    'builders':'.builder-finder', 'messages':'.inbox-page', 'profile':'.profile-page', 'agent':'.own-dashboard',
    'workspace':'.scout-switch', 'mission':'.mc-strip',
    'studio':'.wf-node', 'playground':'#content textarea', 'knowledge':'#content input[type=search]',
}
SCREENS=list(VIEWS)
SIZES=[(320,568),(360,740),(375,667),(390,844),(430,932),(600,800),(760,1024),
       (640,840),(641,840),(768,1024),(844,390),(900,650),(990,700),(991,700),(1024,768),(1180,720),(1280,720),
       (1366,768),(1440,900),(1536,864),(1920,1080)]
CHECK="""() => {
 const bad=[],small=[],all=[]
 const name=el=>el.id||el.getAttribute('aria-label')||el.innerText?.trim().slice(0,35)||el.tagName
 if(document.documentElement.scrollWidth>innerWidth+1) bad.push('page '+document.documentElement.scrollWidth)
  for(const el of document.querySelectorAll('main button,header a,header button,main select,main input,main a,main summary,#more-views a,#more-views button')){
   const r=el.getBoundingClientRect()
   if(!r.width||!r.height||el.closest('[hidden],.maplibregl-map,.sr,.geo')||el.disabled)continue
   const label=name(el)
   if(r.x< -1 || r.right>innerWidth+1){
     let p=el.parentElement,scroll=false
     while(p && p!==document.body){
       if(['auto','scroll'].includes(getComputedStyle(p).overflowX)){scroll=true;break}
       p=p.parentElement
     }
     if(!scroll)bad.push('outside '+label+' '+Math.round(r.x)+'..'+Math.round(r.right))
   }
    if(el.matches('button,header a,summary,#more-views a')&&el.clientWidth&&el.scrollWidth>el.clientWidth+3&&getComputedStyle(el).textOverflow!=='ellipsis')bad.push('clipped '+label)
    if(el.matches('button,header a,summary,#more-views a')&&(r.height<23.99||r.width<23.99))small.push(label)
    if(el.matches('header a,header button,.topline button,.ref-tools button,.desk-search button,.desk-actions button,.desk-examples button')){
      const header=!!el.closest('body>header')
      for(const other of all){
        // Scrollable content can pass behind fixed navigation. Flag collisions
        // within a toolbar, or controls trapped behind a bar at the scroll limit.
        if(header!==other.header){
          const nav=header?r:other.r
          if(nav.top>innerHeight/2?scrollY+innerHeight<document.documentElement.scrollHeight-1:scrollY>1)continue
        }
        if(Math.min(r.right,other.r.right)-Math.max(r.left,other.r.left)>2&&Math.min(r.bottom,other.r.bottom)-Math.max(r.top,other.r.top)>2)bad.push('overlap '+label+' + '+other.label)
      }
      all.push({r,label,header})
   }
 }
 return {bad:[...new Set(bad)],small:[...new Set(small)]}
}"""

def ready(page,screen):
    page.wait_for_selector('body[data-screen='+screen+']',state='attached')
    page.wait_for_selector(VIEWS[screen],timeout=35000)
    if screen=='discover':
        page.wait_for_selector('#atlas .hub-cluster,#atlas .hub-dot,#atlas[hidden]',state='attached',timeout=35000)
    page.evaluate('document.fonts.ready')

def audit(pw,engine,tag,quick):
    browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
    p=browser.new_page(reduced_motion='reduce',viewport=dict(width=1366,height=768))
    p.set_default_timeout(20000)
    results={}
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    try:
        p.goto(HOME,wait_until='domcontentloaded',timeout=60000)
        for screen in SCREENS:
            p.evaluate('(s)=>location.hash=s',screen)
            ready(p,screen)
            p.evaluate('scrollTo(0,0)')
            for w,h in ([(390,844),(1366,768)] if quick else SIZES):
                p.set_viewport_size(dict(width=w,height=h))
                p.evaluate('new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res())))')
                result=p.evaluate(CHECK)
                results[f'{screen}-{w}']=result
                if w in [1366,390] and engine=='chrome':
                    if screen=='discover' and p.locator('#atlas').is_visible():
                        p.wait_for_function("""()=>{const b=document.querySelector('#atlas').getBoundingClientRect()
                            return [...document.querySelectorAll('#atlas .hub-cluster,#atlas .hub-dot')].some(pin=>{
                                const r=pin.getBoundingClientRect()
                                return r.x>=b.x&&r.right<=b.right&&r.y>=b.y&&r.bottom<=b.bottom})}""")
                    p.screenshot(path=OUT/f'{tag}-{screen}-{w}.png',animations='disabled',timeout=20000)
            print(screen,flush=True)
    finally:
        browser.close()
        (OUT/f'{tag}-matrix-{engine}.json').write_text(json.dumps(dict(errors=errors,views=results),indent=2),encoding='utf8')
    bad={key:r['bad'] for key,r in results.items() if r['bad']}
    small={label for r in results.values() for label in r['small']}
    print(engine,len(results),'views,',len(bad),'layout failures,',len(small),'small controls',list(small)[:10])
    assert not (errors or bad or small),(errors[:2],list(bad.items())[:6],list(small)[:10])

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--engine',default='chrome',choices=['chrome','firefox','webkit','chromium'])
    parser.add_argument('--tag',default='layout')
    parser.add_argument('--quick',action='store_true')
    args=parser.parse_args()
    with sync_playwright() as pw:
        audit(pw,args.engine,args.tag,args.quick)
