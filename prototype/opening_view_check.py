"""Saved opening views, private ownership, version conflicts and small screens."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,BASE,ORIGIN,api,button
from accessibility_check import OUT,AXE,RUN
import argparse

def run(browser,engine):
    p,q=[browser.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce') for _ in range(2)]
    errors=[]
    def read(page):
        return page.request.get(BASE+'workspace').json()
    def write(page,**fields):
        values=dict(op='workspace_view',revision=0,view='projects',confirm=True)
        values.update(fields)
        return page.request.post(BASE+'workspace',headers=ORIGIN,data=values).status
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(15000)
    created=[]
    try:
        assert write(q)==401
        for page,alias in [(p,'LayoutFox'),(q,'LayoutOwl')]:
            api(page,'start',alias=alias,adult=True,consent=True)
            created.append(page)
        api(p,'profile',skills='Python',availability='Morning',sharing=True)
        api(p,'agent_memory',interest='Engineer',skill='Python',years=1,project='Synthetic demo')
        api(p,'create',publish=True,name='Synthetic view project',brief='Open source',task='Review',skill='Python',minutes=45,done='Merged')
        original=read(p)['referrals']['memory']
        assert write(p,view='admin')==400 and write(p,confirm=False)==400
        assert write(p,revision=0,owner='another')==400 and write(p,revision=-1)==400
        assert read(p)['profile']['workspaceRevision']==0
        p.goto(HOME+'/#workspace')
        trigger=p.locator('#view-picker')
        panel=p.locator('#view-editor')
        expect(trigger).to_have_text('Overview')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox')
        if engine=='chrome':
            for w,h in [(320,568),(360,740),(390,844),(430,932),(1366,768)]:
                p.set_viewport_size(dict(width=w,height=h))
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),w
                heights=p.locator('.topline .section-heading button').evaluate_all('buttons=>buttons.map(b=>b.offsetHeight)')
                assert max(heights)<=46 and min(heights)>=38 and max(heights)-min(heights)<=4,(w,heights)
                if w==1366:
                    # Account actions live in the site header, view actions in the workspace toolbar.
                    account=p.locator('#account-control').bounding_box()
                    assert abs(trigger.bounding_box()['y']-p.locator('#reload').bounding_box()['y'])<4
                    assert abs(account['y']-p.locator('#show').bounding_box()['y'])<4
                    assert account['y']+account['height']<=trigger.bounding_box()['y']
                if w in (320,390,1366):p.screenshot(path=OUT/f'workspace-member-{w}.png')
        trigger.click()
        expect(panel.locator('input:checked')).to_be_focused()
        panel.locator('input[value=jobs]').check()
        for w,h in [(320,568),(360,740),(390,844),(430,932),(768,1024),(844,390),(1366,768)]:
            p.set_viewport_size(dict(width=w,height=h))
            assert panel.evaluate('d=>d.scrollWidth<=d.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1'),w
            if w in (390,1366) and engine=='chrome':
                panel.evaluate('d=>d.scrollTop=0')
                p.screenshot(path=OUT/f'view-picker-{w}.png')
                p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
                issues=p.evaluate(RUN)['violations']
                assert not issues,issues
        p.keyboard.press('Escape')
        expect(panel).to_be_hidden()
        assert read(p)['profile']['workspaceRevision']==0
        for rev,(view,label) in enumerate([('jobs','Job picks'),('offers','My offers'),('inbox','Inbox'),('projects','Projects'),('startup','Startup'),('overview','Overview')],1):
            p.set_viewport_size(dict(width=390 if rev%2==0 else 1366,height=844))
            trigger.click()
            panel.locator('input[value='+view+']').check()
            button(panel,'Save view').click()
            expect(trigger).to_have_text(label)
            expect(panel).to_be_hidden()
            p.reload()
            expect(trigger).to_have_text(label)
            expect(p.locator('#inbox-sync')).to_have_text('Live inbox')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            if view=='jobs':
                expect(p.locator('.desk-search input')).to_have_value('My job picks')
                expect(p.locator('.refpanel')).to_contain_text('suggested')
            elif view in ('offers','inbox'):
                expect(p.locator('.reftabs [aria-pressed=true]')).to_contain_text(label)
            elif view=='projects':
                expect(p.locator('#content > :first-child')).to_contain_text('Synthetic view project')
            elif view=='startup':
                expect(p.locator('#content > :first-child')).to_contain_text('Your startup')
            else:expect(p.locator('#content > .refdesk:first-child')).to_be_visible()
            info=read(p)
            assert info['profile']['workspaceRevision']==rev and info['profile']['workspaceView']==view
            assert info['referrals']['memory']==original
            assert read(q)['profile']['workspaceView']=='overview'
            assert 'workspaceView' not in str(read(q)['builders'])
        assert write(p,revision=0)==409
        trigger.click()
        panel.locator('input[value=jobs]').check()
        assert write(p,revision=6,view='startup')==200
        button(panel,'Save view').click()
        expect(panel.locator('[role=status]')).to_contain_text('another session')
        assert read(p)['profile']['workspaceView']=='startup'
        assert not errors,errors
        print('PASS',engine,'six persisted opening views, seven sizes, cancellation, version conflicts, private preferences and unchanged agent memory')
    finally:
        for page in created:
            api(page,'delete')
        p.close()
        q.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--engine',choices=['chrome','firefox','webkit'],default='chrome')
    engine=parser.parse_args().engine
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        run(browser,engine)
        browser.close()
