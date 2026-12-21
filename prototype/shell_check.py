"""Verify navigation, tool availability and viewport recovery using a clean browser."""
import sys
from playwright.sync_api import sync_playwright,expect
from layout_matrix_check import HOME, CHECK, SCREENS, OUT
from accessibility_check import AXE,RUN


def test(browser,engine):
    p=browser.new_page(viewport=dict(width=1366,height=768),has_touch=True)
    p.set_default_timeout(45000)
    p.set_default_navigation_timeout(60000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    q=p.locator
    toggle=q('#rail-toggle')
    def frame():
        p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    def check():
        frame()
        result=p.evaluate(CHECK)
        assert not (result['bad'] or result['small']),(p.url,p.viewport_size,result)
    def audit():
        if engine=='chrome':
            results=p.evaluate(RUN)
            assert not results['violations'],results['violations']
    def shot(name):
        if engine=='chrome':p.screenshot(path=OUT/f'rail-{name}.png',animations='disabled')
    p.goto(HOME,wait_until='domcontentloaded')
    expect(q('#agents button')).to_have_count(3,timeout=35000)
    expect(toggle).to_have_accessible_name('Collapse sidebar')
    if engine=='chrome':expect(q('#atlas canvas').first).to_be_visible(timeout=35000)
    previous=q('#atlas').bounding_box()['width']
    toggle.click()
    expect(toggle).to_have_accessible_name('Expand sidebar')
    p.wait_for_function("()=>document.querySelector('header').offsetWidth===74")
    p.wait_for_timeout(320)
    assert q('#atlas').bounding_box()['width']>previous+100
    if engine=='chrome':
        p.wait_for_function("()=>Math.abs(document.querySelector('#atlas canvas').clientWidth-document.querySelector('#atlas').clientWidth)<3")
        p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        audit()
    q('a[href="#workspace"]').first.hover()
    expect(q('#rail-tip')).to_have_text('Workspace')
    p.keyboard.press('Escape')
    expect(q('#rail-tip')).to_be_hidden()
    q('#ask').click()
    expect(q('#ns-input')).to_be_focused()
    p.keyboard.press('Escape')
    q('#show').click()
    expect(q('#plan')).to_be_visible()
    p.keyboard.press('Escape')
    p.reload(wait_until='domcontentloaded')
    expect(toggle).to_have_accessible_name('Expand sidebar')
    if engine=='chrome':p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
    p.emulate_media(reduced_motion='reduce')
    for name in SCREENS:
        q('nav a[href="#'+name+'"]').click()
        expect(q('body')).to_have_attribute('data-screen',name)
        if name!='discover':p.wait_for_selector('#content > *:visible')
        p.evaluate('window.scrollTo(0,0)')
        expect(q('nav [aria-current=page]')).to_have_attribute('href','#'+name)
        if name=='discover' and engine=='chrome':
            expect(q('#atlas .hub-dot').first).to_be_visible()
            q('#agents button').first.focus()
            expect(q('#atlas .hub-preview').first).to_be_attached()
            q('#show-scan').click()
            expect(q('#scan-steps>div')).to_have_count(3)
            q('#show-scan').click()
            q('.street-option summary').click()
            expect(q('#street-info')).to_be_visible()
            expect(q('#streets')).not_to_be_checked()
            p.keyboard.press('Escape')
            expect(q('#street-info')).to_be_hidden()
        if name=='opportunities':
            if q('#open-month').is_visible():q('#open-month').click()
            first=q('#event-dates [data-day]').first
            expect(first).to_be_visible()
            total=q('#events article').count()
            expected=int(first.get_attribute('data-count'))
            first.click()
            expect(q('#events article')).to_have_count(expected)
            q('#reset-day').click()
            expect(q('#events article')).to_have_count(total)
        for width,height in [(1440,900),(1024,768),(1366,768)]:
            p.set_viewport_size(dict(width=width,height=height))
            check()
        shot(name)
        if name=='workspace':
            audit()
            first=q('.market-rail .city-volume').first
            city=first.locator('span').text_content()
            first.click()
            expect(q('#desk-map-city')).to_have_value(city)
            p.keyboard.press('Escape')
            expect(q('#desk-map')).to_be_hidden()
        print(engine,name,'compact desktop passed',flush=True)
    toggle.press('Enter')
    expect(toggle).to_have_accessible_name('Collapse sidebar')
    p.keyboard.press('Control+Backslash')
    expect(toggle).to_have_accessible_name('Expand sidebar')
    p.set_viewport_size(dict(width=390,height=844))
    expect(toggle).to_have_accessible_name('Hide navigation')
    toggle.tap()
    expect(q('nav')).to_be_hidden()
    expect(toggle).to_have_accessible_name('Show navigation')
    for w,h in [(320,568),(390,844),(768,1024),(990,700)]:
        p.set_viewport_size(dict(width=w,height=h))
        check()
    p.set_viewport_size(dict(width=390,height=844))
    q('#ask').tap()
    expect(q('#ns-input')).to_be_visible()
    p.keyboard.press('Escape')
    toggle.tap()
    q('nav a[href="#workspace"]').tap()
    expect(q('.scout-studio')).to_be_visible()
    toggle.tap()
    shot('phone')
    p.set_viewport_size(dict(width=1366,height=768))
    expect(toggle).to_have_accessible_name('Expand sidebar')
    expect(q('nav')).to_be_visible()
    p.set_viewport_size(dict(width=390,height=844))
    expect(q('nav')).to_be_hidden()
    toggle.tap()
    expect(q('nav')).to_be_visible()
    assert not errors,errors
    print('PASS',engine,'compact navigation, touch, keyboard, persistence, help, route transitions')
    p.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        test(browser,engine)
        browser.close()
