"""Exercise actual links (including More), not just direct navigation to hash URLs."""
import argparse
from playwright.sync_api import sync_playwright, expect
from layout_matrix_check import HOME, CHECK, SCREENS, ready


def check_bar(p, route):
    # Test geometry and hit targets. An offscreen sidebar or an overlay can still
    # have the right link text and active route, but cannot be used as a top bar.
    result=p.evaluate('''() => {
        const bar=document.getElementById('primary-links')
        const buttons=[...bar.querySelectorAll('a,button')].filter(b=>b.offsetWidth)
        const rects=buttons.map(b=>b.getBoundingClientRect())
        const hit=rects.every((r,i)=>buttons[i].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
        const end=rects.at(-1)
        return {hit, horizontal:rects.every((r,i)=>Math.abs(r.y-end.y)<3&&(!i||r.x>=rects[i-1].right-1)),
            anchored:innerWidth>=991?end.top<3&&end.height<100:innerHeight-end.bottom<25,
            links:buttons.map(b=>b.hash||b.id),overflow:document.documentElement.scrollWidth-innerWidth}
    }''')
    expected=['#home','#projects','#mission','#messages','more-trigger']
    if p.viewport_size['width']>=991:
        expected.insert(2,'#builders')
    assert result['links']==expected and result['hit'] and result['horizontal'] and result['anchored'] and result['overflow']<=1,(route,result)
    current=p.locator('#primary-links [aria-current=page],#more-views [aria-current=page],#my-profile[aria-current=page],#my-agent[aria-current=page]')
    assert current.count()==1 and current.get_attribute('href')=='#'+route, route
    assert p.locator('#more-trigger.current').count()==int('#'+route not in expected+['#profile','#agent']),route


def test(browser,width,height):
    mobile=width<991
    p=browser.new_page(viewport=dict(width=width,height=height),has_touch=mobile,reduced_motion='reduce')
    p.set_default_timeout(20000)
    p.set_default_navigation_timeout(60000)
    errors=[]
    p.on('pageerror',lambda e:errors.append((p.url,p.viewport_size,str(e))))
    p.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 and r.url.startswith(HOME) else None)
    p.add_init_script("localStorage.setItem('b4r-streets','off');localStorage.setItem('b4r.nav.desktop','compact')")
    q=p.locator
    more,menu=q('#more-trigger'),q('#more-views')
    def click(control):
        if mobile:control.tap()
        else:control.click()
    def visit(route):
        direct=q('#primary-links a[href="#'+route+'"],#my-profile[href="#'+route+'"],#my-agent[href="#'+route+'"]')
        if direct.count():click(direct)
        else:
            click(more)
            expect(menu).to_be_visible()
            click(menu.locator('a[href="#'+route+'"]'))
        ready(p,route)
        assert not menu.is_visible() and more.get_attribute('aria-expanded')=='false',route
        check_bar(p,route)
        print(width,route,'OK',flush=True)

    p.goto(HOME,wait_until='domcontentloaded')
    ready(p,'home')
    check_bar(p,'home')
    more.press('ArrowDown')
    expect(menu.locator('a').first).to_be_focused()
    p.keyboard.press('ArrowRight')
    expect(menu.locator('[href="#workspace"]')).to_be_focused()
    p.keyboard.press('ArrowDown')
    expect(menu.locator('[href="#studio"]')).to_be_focused()
    p.keyboard.press('Escape')
    expect(more).to_be_focused()
    click(more)
    p.mouse.click(4,4)
    expect(menu).to_be_hidden()
    for action,target in [('lab-search','#lab-palette input'),('lab-feed','#lab-palette[open]'),('work-menu','#work-actions[open]')]:
        click(more);click(menu.locator(f'[data-launch="{action}"]'))
        expect(q(target)).to_be_visible()
        p.keyboard.press('Escape')
        expect(menu).to_be_hidden()
        expect(more).to_be_focused()
    click(more);click(menu.locator('[data-launch=lab-theme]'))
    expect(q('body')).to_have_attribute('data-theme','dark')
    visit('workspace')
    expect(q('body')).to_have_attribute('data-theme','dark')
    click(q('#workspace-theme'))
    expect(q('body')).to_have_attribute('data-theme','light')
    for command,view in [('Inspect scout runs','runs'),('Skills and evidence','skills'),('Permissions and schedules','access')]:
        p.keyboard.press('Control+k')
        field=q('#quick-find input')
        field.fill(command);field.press('Enter')
        expect(q('.scout-switch [aria-pressed=true]')).to_have_attribute('data-view',view)
        expect(q('.scout-studio')).to_have_attribute('data-view',view)
    click(q('.scout-switch [data-view=graph]'))
    for node in q('.flow-board .flow-node').all():
        click(node)
        expect(node).to_have_attribute('aria-pressed','true')
        expect(q('#scout-inspector')).to_be_visible()
    first=q('.market-rail .city-volume').first
    if first.is_visible():
        city=first.locator('span').text_content();click(first)
        expect(q('#desk-map-city')).to_have_value(city)
        p.keyboard.press('Escape')
        expect(q('#desk-map')).to_be_hidden()
    visit('studio')
    p.go_back();ready(p,'workspace');check_bar(p,'workspace')
    click(q('.agent-figure'))
    expect(q('.agent-inspector')).to_be_visible()
    p.go_forward();ready(p,'studio');check_bar(p,'studio')
    expect(q('dialog[open]')).to_have_count(0)
    p.reload(wait_until='domcontentloaded');ready(p,'studio');check_bar(p,'studio')
    for route in SCREENS:
        if route in ('workspace','studio'):continue
        visit(route)
        if route=='discover' and q('#atlas').is_visible():
            expect(q('#agents button')).to_have_count(3)
            click(q('#wide-view'))
            expect(q('#map-work.wide')).to_be_visible()
            for _ in range(8):
                p.keyboard.press('Shift+Tab')
                assert p.evaluate('document.activeElement===document.body || !!document.activeElement.closest("#map-work")')
            p.keyboard.press('Escape')
            expect(q('#wide-view')).to_be_focused()
            check_bar(p,route)
            click(q('#show-scan'))
            expect(q('#scan-steps>div')).to_have_count(3)
            click(q('#show-scan'))
            click(q('.street-option summary'))
            expect(q('#street-info')).to_be_visible()
            expect(q('#streets')).not_to_be_checked()
            p.keyboard.press('Escape')
            expect(q('#street-info')).to_be_hidden()
        if route=='opportunities':
            if q('#open-month').is_visible():click(q('#open-month'))
            day=q('#event-dates [data-day]').first
            if day.is_visible():
                total=q('#events article').count()
                count=int(day.get_attribute('data-count'));click(day)
                expect(q('#events article')).to_have_count(count)
                click(q('#reset-day'))
                expect(q('#events article')).to_have_count(total)
            q('#event-search').fill('hackathon')
            click(q('#content .ref-modes button').last)
            q('.ref-jobs input').fill('Python')
            chip=q('.scout-options button').first
            if chip.is_visible():click(chip)
            click(q('#content .ref-modes button').first)
            expect(q('#event-search')).to_have_value('hackathon')
            click(q('#content .ref-modes button').last)
            expect(q('.ref-jobs input')).to_have_value('Python')
            if chip.is_visible():expect(chip).to_have_attribute('aria-pressed','true')
    click(q('#ask'));expect(q('#bot')).to_be_visible();p.keyboard.press('Escape')
    click(q('#show'));expect(q('#plan')).to_be_visible();p.keyboard.press('Escape')
    visit('home')
    p.evaluate('window.scrollTo(0,document.body.scrollHeight)')
    check_bar(p,'home')
    visit('workspace')
    assert p.evaluate('scrollY')==0
    for w,h in [(320,568),(844,390),(990,720),(991,720),(1366,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_function('n=>document.querySelectorAll("#primary-links a").length===n',arg=5 if w>=991 else 4)
        check_bar(p,'workspace')
        click(more);expect(menu).to_be_visible()
        assert menu.evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().bottom<=innerHeight'),w
        result=p.evaluate(CHECK)
        assert not (result['bad'] or result['small']),(w,result)
        p.keyboard.press('Escape')
    if mobile:
        p.set_viewport_size(dict(width=width,height=height))
        toggle=q('#rail-toggle');click(toggle)
        expect(q('#primary-links')).to_be_hidden()
        p.reload(wait_until='domcontentloaded');ready(p,'workspace')
        expect(toggle).to_have_accessible_name('Show navigation')
        click(toggle);check_bar(p,'workspace')
    assert not errors,errors
    print('PASS',width,'all',len(SCREENS),'destinations, More, history, resize, shortcuts and dialogs',flush=True)
    p.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('engine',nargs='?',default='chromium',choices=['chrome','chromium','firefox','webkit'])
    parser.add_argument('--device',choices=['desktop','phone'])
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if args.engine=='chrome' else getattr(pw,args.engine).launch()
        if args.device!='phone':test(browser,1366,768)
        if args.device!='desktop':test(browser,390,844)
        browser.close()
