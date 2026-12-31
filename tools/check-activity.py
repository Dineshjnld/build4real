"""Browser-only checks. No Telegram credentials, external network or user data."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import check_wwaw

if len(sys.argv)>1:
    check_wwaw.DIST=Path(sys.argv[1]).resolve()
shots=check_wwaw.ROOT/'docs'/'screenshots'
shots.mkdir(parents=True,exist_ok=True)
with check_wwaw.preview() as url, sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    for width,height in ((1440,900),(390,844)):
        page=browser.new_page(viewport=dict(width=width,height=height),reduced_motion='reduce',locale='en-US')
        page.set_default_timeout(45000)
        errors=[]
        page.on('pageerror',lambda exc: errors.append(str(exc)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) and r.request.method=='GET' else r.abort())
        q=page.locator
        page.goto(url+'#agent',wait_until='domcontentloaded')
        q('.own-tab[href="#agent/connections"]').click()
        expect(q('.own-connections')).to_contain_text('Public demo')
        q('.own-connections summary').click()
        expect(q('.own-connections details a')).to_be_visible()
        page.evaluate('document.fonts.ready')
        def capture(name):
            page.wait_for_timeout(500)
            page.screenshot(path=shots/f'{name}-{width}.png')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        capture('connections')
        q('.own-connections a[href="#mission"]').click()
        expect(q('.mc-map-title')).to_contain_text('nodes verified')
        q('.mc-guide summary').click()
        capture('mission')
        q('.mc-guide button').first.click()
        expect(q('.own-plan-form')).to_be_visible()
        assert not errors,errors
        print('Public UI passed',width,flush=True)
        if width==1440:
            # Isolate controls from the guest shell and exercise the HTTP contract
            # using fixtures. Do not capture fabricated session data in screenshots.
            state=dict(enabled=True,connected=False,pending=False,mode='silent')
            def mock(route):
                req=route.request
                path=req.url.split('/')[-1]
                payload=req.post_data_json if req.method=='POST' else {}
                if path=='status':
                    return route.fulfill(json=state)
                if path=='connect':
                    assert payload==dict(mode='live',kind='managed')
                    state.update(payload,pending=True)
                    return route.fulfill(json={'url':'https://t.me/managerbot?start=fixture'})
                if path=='confirm':
                    assert payload==dict(code='abcdef01')
                    state.update(verify=False,url='https://t.me/newbot/managerbot/AgentBot?name=Fixture')
                    return route.fulfill(json={'url':state['url']})
                if path=='upgrade':
                    state.update(upgrade_url='https://t.me/newbot/managerbot/AgentBot?name=Fixture')
                    return route.fulfill(json={'url':state['upgrade_url']})
                if path=='cancel-upgrade':
                    state.pop('upgrade_url',None)
                    return route.fulfill(json={'ok':True})
                if path=='preferences':
                    assert payload==dict(mode='approval')
                    state.update(payload)
                elif path=='disconnect':
                    state.update(connected=False,active=False,url=None,managed_available=False)
                elif path.startswith('events?after='):
                    return route.fulfill(json={'events':[dict(sequence=1,session_id='x',execution_mode='service',channel='team',
                        timestamp='2026-12-30T01:02:03Z',requires_approval=True,message='Fixture <b>team</b>',delivery='queued')]})
                else:
                    return route.abort()
                route.fulfill(json={'ok':True})
            page.route(url+'api/**',mock)
            page.evaluate("""async()=>{
                const {mountConnections}=await import('./assets/agent-connections.js')
                const {activityFeed}=await import('./assets/mission-activity.js')
                const signal=new AbortController().signal, profile={}
                const panel=document.querySelector('.own-pane')
                panel.replaceChildren()
                mountConnections(panel,{profile,signal})
                panel.append(activityFeed({data:{profile},turns:[]},signal))
            }""")
            press=lambda text:page.get_by_role('button',name=text,exact=True).click()
            q('.connection-body select').select_option('live')
            press('Create personal Telegram bot')
            expect(page.get_by_role('link',name='Open Telegram website')).to_have_attribute('href','https://t.me/managerbot?start=fixture')
            state.update(verify=True)
            press('Check status')
            q('.connection-body input').fill('abcdef01')
            press('Verify account')
            expect(page.get_by_role('link',name='Open Telegram website')).to_have_attribute('href','https://t.me/newbot/managerbot/AgentBot?name=Fixture')
            state.update(connected=True,pending=False,active=True,url='https://t.me/AgentBot',
                         team_updates_available=False)
            press('Check status')
            expect(q('.connection-heading')).to_contain_text('Connected')
            limitation = q('.connection-body').get_by_text('New team messages are available', exact=False)
            expect(limitation).to_be_visible()
            state.update(team_updates_available=True)
            press('Check status')
            expect(limitation).to_have_count(0)
            q('.connection-body select').select_option('approval')
            press('Save preferences')
            expect(q('.own-pane')).to_contain_text('Notification preferences saved.')
            state.update(kind='shared',managed_available=True,username='ManagerBot')
            press('Check status')
            press('Create personal Telegram bot')
            expect(page.get_by_role('link',name='Finish via Telegram website')).to_have_attribute('href','https://t.me/newbot/managerbot/AgentBot?name=Fixture')
            press('Cancel upgrade')
            expect(page.get_by_role('button',name='Create personal Telegram bot')).to_be_visible()
            page.once('dialog',lambda d:d.accept())
            press('Disconnect')
            expect(q('.connection-heading')).to_contain_text('Disconnected')
            expect(page.get_by_role('button',name='Use shared bot')).to_be_visible()
            expect(page.get_by_role('button',name='Create personal Telegram bot')).to_have_count(0)
            expect(q('.mc-activity li')).to_contain_text('Fixture <b>team</b>')
            expect(q('.mc-activity li a')).to_have_attribute('href','#workspace/projects')
            q('.mc-options select').first.select_option('Referral')
            expect(q('.mc-activity li')).to_have_count(0)
            press('Pause feed')
            press('Resume feed')
            page.evaluate("window.dispatchEvent(new Event('b4r:clear-drafts'))")
            expect(q('.connection-body button')).to_have_count(0)
            assert not errors,errors
            print('Session and Telegram fixtures passed',flush=True)
        page.close()
    browser.close()
