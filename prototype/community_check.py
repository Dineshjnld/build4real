"""Run against the local Rust services with isolated fictional demo profiles."""
from uuid import uuid4
import sys
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:8746/'
name = 'Garden planner ' + uuid4().hex[:6]
errors = []


def click(scope, label):
    scope.get_by_role('button', name=label, exact=True).click()


def send(page, values):
    form = page.locator('#fields')
    for key, value in values.items():
        control = form.locator(f'[name="{key}"]')
        if value is True:
            control.check()
        elif key in ('hub','city'):
            control.select_option(label=value)
        else:
            control.fill(value)
    form.locator('[type=submit]').click()
    expect(page.locator('#editor')).to_be_hidden()
    expect(page.locator('#feedback')).not_to_have_text('Loading…')


def project(page):
    return page.locator('#content article:visible,#opening-list article:visible').filter(has_text=name)


def visit(page,route):
    direct=page.locator('#primary-links [href="#'+route+'"]')
    if direct.count():direct.click()
    else:
        page.locator('#more-trigger').click()
        page.locator('#more-views [href="#'+route+'"]').click()
    expect(page.locator('body')).to_have_attribute('data-screen',route)


with sync_playwright() as pw:
    fallback='--no-webgl' in sys.argv
    browser = pw.chromium.launch(channel='chrome',args=['--disable-webgl'] if fallback else ['--enable-unsafe-swiftshader'])
    owner, helper = [browser.new_page(viewport=dict(width=w, height=810)) for w in (1366, 375)]
    try:
        for page, alias in [(owner, 'Demo Oak'), (helper, 'Demo Pine')]:
            page.set_default_timeout(18000)
            page.set_default_navigation_timeout(60000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.accept())
            page.goto(url + '#workspace')
            click(page.locator('.desk-actions'), 'Create profile')
            send(page, dict(alias=alias, adult=True, consent=True))
            expect(page.get_by_role('heading', name=alias)).to_be_visible()
        visit(helper,'startups')
        helper.get_by_label('Filter startups by city').select_option(label='Hyderabad')
        helper.locator('#hiring-search').fill('Skyroot')
        expect(helper.locator('#content .directory-link').filter(has_text='Skyroot')).to_have_count(1)
        helper.locator('#hiring-search').fill('Darwinbox')
        expect(helper.locator('#content .directory-link').filter(has_text='Darwinbox')).to_have_count(1)
        click(helper,'List a startup')
        send(helper,dict(name='Garden Tools',city='London',careers='https://example.org/jobs',confirm=True))
        expect(helper.locator('#content')).to_contain_text('Review status · pending')
        click(helper,'Withdraw listing')
        expect(helper.locator('#feedback')).to_have_text('Listing withdrawn.')
        click(owner, 'Post project')
        send(owner, dict(name=name, brief='Help gardeners plan planting dates.',
                         task='Add date validation', skill='Calendar QA', minutes='90',
                         done='All calendar tests pass', publish=True))
        expect(project(owner)).to_be_visible()
        click(project(owner),'Add project hub')
        send(owner,dict(hub='Vijayawada',confirm=True))
        expect(project(owner)).to_contain_text('Project hub · Vijayawada')
        visit(helper,'discover')
        expect(project(helper)).to_be_visible()
        helper.locator('#brief-open').click()
        brief_project=helper.locator('#brief-results article').filter(has_text=name)
        expect(brief_project).to_contain_text('Calendar QA')
        click(brief_project,'Review project')
        expect(helper.locator('#editor')).to_be_visible()
        helper.keyboard.press('Escape')
        expect(helper.locator('#brief-results')).to_be_empty()
        if '--astra' in sys.argv:
            helper.locator('#agents button').last.click()
            helper.locator('#project-intent').fill('Calendar QA in Vijayawada, up to 90 minutes')
            click(helper.locator('#ask-projects'),'Ask Astra')
            expect(helper.locator('#project-plan')).to_contain_text('Up to 90 min',timeout=30000)
            expect(helper.locator('#project-plan')).to_contain_text('Vijayawada')
            expect(helper.locator('#agent-items')).to_contain_text(name)
            expect(helper.locator('#agent-items')).to_contain_text('All calendar tests pass')
            click(helper.locator('#agent-items article').filter(has_text=name),'Review project')
            expect(helper.locator('#editor')).to_be_visible()
            helper.keyboard.press('Escape')
        helper.locator('#browse-kind').select_option('projects')
        pin=helper.locator('.hub-dot[title*="Vijayawada"]')
        if fallback:
            expect(helper.locator('#map-state')).to_contain_text('Map unavailable')
            expect(project(helper)).to_contain_text('Vijayawada')
        else:
            pin.click(timeout=15000)
            expect(helper.locator('#scope-name')).to_have_text('Vijayawada')
            expect(helper.locator('#companies a').first).to_be_attached()
            helper.locator('#scope-clear').click()
        helper.locator('#country').select_option('')
        click(project(owner),'Remove project hub')
        expect(project(owner)).not_to_contain_text('Vijayawada')
        click(helper,'Refresh openings')
        expect(project(helper)).not_to_contain_text('Vijayawada',timeout=22000)
        expect(pin).to_have_count(0)
        helper.locator('#filter-button').click()
        helper.locator('#skill').select_option(label='Python')
        expect(project(helper)).to_have_count(0)
        helper.locator('#skill').select_option(label='Calendar QA')
        expect(project(helper)).to_be_visible()
        helper.locator('#time').select_option('60')
        expect(project(helper)).to_have_count(0)
        helper.locator('#time').select_option('90')
        expect(project(helper)).to_be_visible()
        assert helper.evaluate('document.documentElement.scrollWidth <= innerWidth')
        click(project(owner), 'Pause applications')
        expect(project(owner)).to_contain_text('paused')
        click(project(helper), 'Review opening')
        expect(helper.locator('#opening-status')).to_contain_text('changed')
        expect(helper.locator('#editor')).to_be_hidden()
        click(project(owner), 'Reopen')
        expect(project(owner)).to_contain_text('open')
        click(helper, 'Refresh openings')
        click(project(helper), 'Review opening')
        send(helper, dict(note='Test leap years first.', confirm=True))
        expect(project(helper)).to_contain_text('pending')
        click(owner, 'Refresh')
        click(project(owner), 'Accept')
        expect(project(owner)).to_contain_text('accepted')
        click(helper, 'Refresh')
        click(project(helper), 'Post update')
        send(helper, dict(note='Leap days covered'))
        expect(project(helper)).to_contain_text('Leap days covered')
        visit(helper,'projects')
        room=helper.locator('.team-room')
        expect(room).to_contain_text('Leap days covered')
        room.get_by_label('New team update').fill('Year boundary tests ready')
        click(room,'Post update')
        expect(room).to_contain_text('Year boundary tests ready')
        expect(owner.locator('.team-room')).to_contain_text('Year boundary tests ready',timeout=30000)
        room.locator('.project-agent summary').click()
        room.locator('.pa-questions button').first.click()
        preview=room.locator('.pa-preview').inner_text()
        assert preview.strip()
        expect(room.locator('.pa-share')).to_be_disabled()
        expect(owner.locator('.tr-agent-note')).to_have_count(0)
        room.locator('.project-agent input[type=checkbox]').check()
        room.locator('.pa-share').click()
        expect(owner.locator('.tr-agent-note span')).to_have_text(preview,timeout=30000)
        click(room,'Approve & ask')
        remote=owner.locator('.live-agent')
        expect(remote).to_contain_text('Approve & reply',timeout=30000)
        answer=remote.locator('.live-draft').inner_text()
        assert 'agent replies' in answer
        expect(room.locator('.tr-thread')).not_to_contain_text(answer)
        click(remote,'Approve & reply')
        expect(room.locator('.tr-thread')).to_contain_text(answer,timeout=30000)
        if '--world' in sys.argv:
            for tab in (owner,helper):
                tab.emulate_media(reduced_motion='reduce')
                tab.evaluate("location.hash='world'")
                expect(tab.locator('body')).to_have_attribute('data-world','')
                if not fallback:
                    expect(tab.locator('.city-actors.models-ready')).to_be_visible(timeout=90000)
                    renderer=tab.locator('#atlas canvas.maplibregl-canvas').evaluate('''canvas=>{
                        const gl=canvas.getContext("webgl2")
                        if(!gl||gl.isContextLost())return null
                        const ext=gl.getExtension("WEBGL_debug_renderer_info")
                        return gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
                    }''')
                    assert renderer
                    print('WebGL2',renderer,flush=True)
                    assert tab.locator('#atlas').evaluate('el=>el.clientWidth>=innerWidth-2 && el.clientHeight>=innerHeight-2')
                print('World ready',tab.viewport_size,flush=True)
                tab.locator('#team-toggle').click(timeout=60000)
                expect(tab.locator('#world-team')).to_contain_text('Connected',timeout=60000)
            click(helper.locator('#world-team'),'Approve question')
            expect(owner.locator('#world-team')).to_contain_text('Approve reply',timeout=20000)
            response=owner.locator('#world-team p').last.inner_text()
            click(owner.locator('#world-team'),'Approve reply')
            expect(helper.locator('#world-team')).to_contain_text(response,timeout=20000)
            if not fallback:expect(helper.locator('#city-tour output')).to_contain_text('Message from')
            for tab in (owner,helper):
                tab.evaluate("location.hash='projects'")
                expect(tab.locator('.team-room')).to_be_visible(timeout=30000)
        visit(helper,'workspace')
        for action in ['Request changes', 'Approve and ship']:
            click(helper, 'Refresh')
            click(project(helper), 'Submit work')
            send(helper, dict(evidence='Calendar tests passed'))
            click(owner, 'Refresh')
            expect(project(owner)).to_contain_text('Calendar tests passed')
            click(project(owner), action)
            expect(project(owner)).to_contain_text('active' if action.startswith('Request') else 'shipped')
        click(helper, 'Refresh')
        click(project(helper), 'Show my alias on this project')
        expect(project(helper)).to_contain_text('Contributor · Demo Pine')
        assert helper.evaluate('document.documentElement.scrollWidth <= innerWidth')
        click(project(helper), 'Hide public credit')
        expect(project(helper)).not_to_contain_text('Contributor · Demo Pine')
        assert not errors, errors
    finally:
        for page in [helper, owner]:
            # This page owns its fresh, isolated demo profile. Clean up even if
            # the UI check failed partway through a form or a route transition.
            if page.request.get(url+'api/workspace').json().get('profile'):
                deleted=page.request.post(url+'api/workspace',headers={'Origin':url.rstrip('/')},data={'op':'delete','confirm':True})
                assert deleted.ok,deleted.status
        browser.close()
print('PASS desktop and mobile collaboration, revisions, credit, cleanup')
