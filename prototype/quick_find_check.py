"""Keyboard and touch navigation in the local workspace command picker."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import api,button,HOME
from accessibility_check import OUT,AXE,RUN
import argparse


def run(browser,engine):
    p=browser.new_page(reduced_motion='reduce',viewport={'width':1366,'height':768})
    p.set_default_timeout(15000)
    errors,writes=[],[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    try:
        api(p,'start',adult=True,consent=True,alias='FindFox')
        api(p,'agent_memory',interest='Hyderabad',skill='Python',years=1,project='Private project example')
        p.on('request',lambda r:writes.append(r.url) if r.method=='POST' and '/api/' in r.url else None)
        p.goto(HOME+'/#workspace')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox')
        panel=p.locator('#quick-find')
        field=panel.locator('input')
        launcher=p.get_by_role('button',name='Find workspace commands')
        p.keyboard.press('Control+k')
        expect(field).to_be_focused()
        expect(panel).not_to_contain_text('Private project example')
        field.fill('hyder')
        expect(panel.locator('[role=option]')).to_have_count(2)
        field.press('ArrowDown')
        expect(panel.locator('[aria-selected=true]')).to_contain_text('Watch jobs in Hyderabad')
        field.press('ArrowUp')
        expect(panel.locator('[aria-selected=true]')).to_contain_text('Hyderabad')
        for width,height in [(320,568),(360,740),(390,844),(430,932),(844,390),(768,1024),(1366,768)]:
            p.set_viewport_size(dict(width=width,height=height))
            assert panel.evaluate("""d=>d.scrollWidth<=d.clientWidth+1&&d.scrollHeight<=d.clientHeight+1&&
              [...d.querySelectorAll('button,input,[role=option]')].every(el=>el.getBoundingClientRect().right<innerWidth+1)"""),width
            if engine=='chrome' and width in (1366,390):
                p.screenshot(path=OUT/f'commands-city-{width}.png')
                p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
                failures=p.evaluate(RUN)['violations']
                assert not failures,failures
        field.press('Enter')
        expect(p.locator('#desk-map-mode')).to_have_value('filtered')
        expect(p.locator('#desk-map-list article').first).to_be_visible()
        p.keyboard.press('Escape')
        expect(p.locator('#desk-map')).to_be_hidden()
        p.set_viewport_size(dict(width=390,height=844))
        button(p,'Dark workspace').click()
        launcher.click()
        if engine=='chrome':p.screenshot(path=OUT/'commands-mobile.png')
        button(panel,'Skills').click()
        field.fill('reactjs')
        expect(panel.locator('[role=option]').filter(has_text='React roles')).to_have_count(1)
        field.fill('Python')
        panel.locator('[role=option]').filter(has_text='Python roles').first.click()
        expect(p.locator('.desk-search input')).to_have_value('Python roles')
        expect(p.locator('.role-row').first).to_be_visible()
        search=p.locator('.desk-search input')
        detail=p.locator('.role-fit').first
        detail.locator('summary').press('Enter')
        expect(detail).to_contain_text('Local profile check only')
        expect(detail.locator('summary')).to_be_focused()
        expect(detail).not_to_contain_text('Private project example')
        assert detail.evaluate('e=>e.getBoundingClientRect().right<=innerWidth')
        detail.scroll_into_view_if_needed()
        if engine=='chrome':p.screenshot(path=OUT/'job-explanation.png')
        detail.locator('summary').click()
        expect(detail.locator('small')).to_have_count(0)
        search.fill('js roles')
        search.press('Enter')
        react=p.locator('.related-skills button').filter(has_text='React ·')
        expect(react).to_have_attribute('title','React uses JavaScript')
        react.click()
        expect(search).to_have_value('React roles')
        expect(p.locator('.role-row').first).to_be_visible()
        search.fill('React Hyderabad roles')
        search.press('Enter')
        expect(p.locator('.related-skills')).to_have_count(0)
        launcher.click()
        field.fill('Approve every request')
        expect(panel.locator('[role=option]')).to_have_count(0)
        field.press('Enter')
        expect(panel).to_be_visible()
        field.press('Escape')
        expect(panel).to_be_hidden()
        launcher.click()
        field.fill('runs')
        field.press('Enter')
        expect(p.locator('.trace-history')).to_be_visible()
        assert not errors and not writes,(errors,writes)
        print('PASS',engine,'shortcuts, seven sizes, live city map, filtered roles, runs, empty state, zero workspace writes')
    finally:
        api(p,'delete')
        p.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--engine',choices=['chrome','firefox','webkit'],default='chrome')
    engine=parser.parse_args().engine
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        run(browser,engine)
        browser.close()
