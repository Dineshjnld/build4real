"""Local applicant and employee in separate browser contexts. No provider calls."""
from playwright.sync_api import sync_playwright,expect
import sys
base='http://127.0.0.1:'+(sys.argv[1] if len(sys.argv)>1 else '8758')
def post(page,op,**args):
    r=page.request.post(base+'/api/workspace',headers={'Origin':base},data=dict(op=op,confirm=True,**args))
    assert r.ok,(op,r.status)
def click(p,text):
    p.get_by_role('button',name=text,exact=True).first.click()
def submit(p):
    p.locator('#fields [name=confirm]').check()
    p.locator('#fields [type=submit]').click()
    expect(p.locator('#editor')).to_be_hidden()
def open_tab(p,name):
    p.locator('.rh-stages button').filter(has_text=name).first.click()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    people=[];errors=[]
    try:
        for name,w in [('RiverApplicant',1440),('ValleyEmployee',390)]:
            p=browser.new_page(viewport=dict(width=w,height=900),reduced_motion='reduce')
            p.set_default_timeout(8500)
            p.on('pageerror',lambda e:errors.append(str(e)))
            post(p,'start',alias=name,adult=True,consent=True)
            people.append(p)
        a,b=people
        post(a,'agent_memory',skill='Python',project='Demo weather viewer',interest='Software',years=2,testing='I replayed weather data.',debugging='Do not disclose this.')
        post(b,'offer_referral',job='SandSpace Technologies · Software Trainee · Vijayawada',skill='Python',years=2,topic='testing')
        for p in people:p.goto(base+'/#referrals')
        click(a,'Run my agent')
        expect(a.locator('.rh-status')).to_contain_text('Checked at')
        a.locator('.rh-trace summary').click()
        for step in ['Refresh openings','Read offers','Check eligibility']:
            expect(a.locator('.rh-trace')).to_contain_text(step)
        expect(a.locator('.rh-trace')).not_to_contain_text('Do not disclose')
        click(a,'Review match')
        expect(a.locator('#fields')).not_to_contain_text('I replayed')
        submit(a)
        click(a,'Preview answer')
        expect(a.locator('#fields')).to_contain_text('I replayed')
        expect(a.locator('#fields')).not_to_contain_text('Do not disclose')
        submit(a)
        click(a,'Approve introduction')
        submit(a)
        open_tab(a,'Inbox')
        expect(a.locator('.rh')).to_contain_text('No unlocked')
        b.locator('#ask').click()
        click(b,'Actions & approvals')
        click(b,'Referrer approvals')
        bot=b.locator('#bot')
        expect(bot).to_contain_text('I replayed')
        expect(bot).not_to_contain_text('Do not disclose')
        assert bot.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        bot.get_by_role('button',name='Approve introduction').click()
        submit(b)
        expect(a.get_by_role('button',name='Write message')).to_be_visible(timeout=14000)
        click(a,'Write message')
        a.locator('#fields [name=body]').fill('Thanks for reviewing my project.')
        submit(a)
        b.keyboard.press('Escape')
        b.reload()
        click(b,'Give referrals')
        open_tab(b,'Inbox')
        expect(b.locator('.rh')).to_contain_text('Thanks for reviewing my project.')
        assert not errors,errors
        print('PASS two profiles, agent run, topic-only draft, consent, assistant approval and chat')
    finally:
        for p in people:post(p,'delete')
        browser.close()
