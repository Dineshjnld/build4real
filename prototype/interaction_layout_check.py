"""Exercise agent controls, motion, keyboard, touch and live map resizing on loopback."""
from pathlib import Path
from map_ui import expect_map_overview
from playwright.sync_api import sync_playwright, expect
from screening_ui_check import button, HOME

OUT=Path(__file__).resolve().parents[1]/'research'
fit="""el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().left>=0&&
el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().bottom<=innerHeight+1"""


def interactions(browser,engine):
    errors=[]
    for width,height,touch in [(1366,768,False),(390,844,True),(320,568,True),(844,390,True)]:
        p=browser.new_page(viewport={'width':width,'height':height},has_touch=touch,
                           reduced_motion='reduce' if touch else 'no-preference')
        p.set_default_timeout(12000)
        p.set_default_navigation_timeout(45000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        avatar=button(p,'Inspect workspace agent')
        expect(avatar).to_be_hidden()
        button(p,'Graph').click()
        expect(avatar).to_be_visible()
        motion=avatar.locator('.agent-face').evaluate('el=>getComputedStyle(el).animationName')
        assert (motion=='none')==touch,(motion,width)
        if touch:
            avatar.tap()
        else:
            avatar.focus()
            p.keyboard.press('Enter')
        log=p.get_by_role('dialog',name='Agent activity')
        expect(log).to_be_visible()
        expect(log.locator('.inspect-step')).to_have_count(4)
        expect(log).to_contain_text('No model tokens')
        assert log.evaluate(fit),(width,'log')
        if engine=='chrome' and width in (1366,390):
            p.screenshot(path=OUT/f'activity-{width}.png',animations='disabled')
        p.keyboard.press('Escape')
        expect(log).to_have_count(0)
        if not touch:
            expect(avatar).to_be_focused()
        button(p,'View agent activity').click()
        expect(log).to_be_visible()
        if button(p,'See roles on map').count():
            button(p,'See roles on map').click()
            expect(p.locator('#desk-map')).to_be_visible()
            assert p.locator('#desk-map').evaluate(fit),(width,'map')
            p.keyboard.press('Escape')
        else:
            p.keyboard.press('Escape')
        button(p,'Create profile').click()
        expect(p.locator('#editor')).to_be_visible()
        assert p.locator('#editor').evaluate(fit),(width,'editor')
        p.keyboard.press('Escape')
        p.locator('#ask').click()
        expect(p.locator('#bot')).to_be_visible()
        assert p.locator('#bot').evaluate(fit),(width,'bot')
        expect(p.locator('#ns-input')).to_be_focused(timeout=18000)
        for selector in ['#ns-input','#ns-send','#bot .bot-head form button','#ask-map']:
            expect(p.locator(selector)).to_be_in_viewport(ratio=1)
        if engine=='chrome' and width in (390,320,844):
            p.screenshot(path=OUT/f'ask-layout-{width}.png',animations='disabled')
        p.keyboard.press('Escape')
        expect(p.locator('#bot')).to_be_hidden()
        for name in ['projects','opportunities','builders','startups','workspace']:
            if name in ('builders','startups','workspace'):
                p.locator('#more-trigger').click()
                p.locator(f'#more-views a[href="#{name}"]').click()
            else:
                p.locator(f'#primary-links a[href="#{name}"]').click()
            expect(p.locator('body')).to_have_attribute('data-screen',name)
            expect(p.locator('#content > *').first).to_be_visible()
        p.close()
        print(engine,width,'dialogs and navigation',flush=True)
    assert not errors,errors[:2]


def resize(browser):
    p=browser.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce')
    p.goto(HOME+'/#workspace')
    expect(button(p,'Graph')).to_be_visible()
    p.locator('nav a[href="#discover"]').click()
    expect_map_overview(p)
    for w,h in [(1366,768),(390,844),(320,568),(844,390),(1024,768),(1440,900)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_function("""()=> {
          const r=document.querySelector('#atlas').getBoundingClientRect()
          return [...document.querySelectorAll('#atlas .hub-dot,#atlas .hub-cluster')].some(el=>{
             const a=el.getBoundingClientRect()
             return a.x>=r.x&&a.right<=r.right&&a.y>=r.y&&a.bottom<=r.bottom
          })
        }""",timeout=8000)
        p.wait_for_timeout(320)
        result=p.evaluate("""()=>{
          const a=document.querySelector('.street-option').getBoundingClientRect()
          const b=document.querySelector('#area-scan').getBoundingClientRect()
          const r=document.querySelector('#atlas').getBoundingClientRect()
          const visible=[...document.querySelectorAll('#atlas .hub-dot,#atlas .hub-cluster')].filter(el=>{
            const v=el.getBoundingClientRect()
            return v.x>=r.x&&v.right<=r.right&&v.y>=r.y&&v.bottom<=r.bottom
          }).length
          return [visible,Math.round(b.left-a.right)]
        }""")
        print(w,'pins, controls gap',result,flush=True)
        p.locator('.geo').screenshot(path=OUT/f'overview-{w}.png',animations='disabled')
        assert result[0] and result[1]>=3,(w,result)
    p.close()


if __name__=='__main__':
    import sys
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        if engine=='chrome':
            resize(browser)
        interactions(browser,engine)
        browser.close()
