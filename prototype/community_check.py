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
    return page.locator('article').filter(has_text=name)


with sync_playwright() as pw:
    fallback='--no-webgl' in sys.argv
    browser = pw.chromium.launch(channel='chrome',args=['--disable-webgl'] if fallback else [])
    owner, helper = [browser.new_page(viewport=dict(width=w, height=810)) for w in (1366, 375)]
    try:
        for page, alias in [(owner, 'Demo Oak'), (helper, 'Demo Pine')]:
            page.set_default_timeout(6000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.accept())
            page.goto(url + '#workspace')
            click(page, 'Create profile')
            send(page, dict(alias=alias, adult=True, consent=True))
            expect(page.get_by_role('heading', name=alias)).to_be_visible()
        helper.get_by_role('link',name='Startups').click()
        helper.locator('#content select').select_option(label='Hyderabad')
        expect(helper.locator('#content .directory-link').filter(has_text='Skyroot')).to_have_count(1)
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
        helper.get_by_role('link', name='Discover').click()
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
        pin=helper.get_by_role('button',name='Vijayawada volunteer openings, 1')
        if fallback:
            expect(helper.locator('#map-state')).to_contain_text('Map unavailable')
            expect(project(helper)).to_contain_text('Vijayawada')
        else:
            for _ in range(4):
                cluster=helper.locator('.hub-cluster[title*="Vijayawada"]')
                if not cluster.count():break
                label=cluster.first.get_attribute('title')
                cluster.first.click()
                helper.get_by_role('button',name=label,exact=True).wait_for(state='detached',timeout=8000)
            pin.click(timeout=15000)
            expect(helper.locator('#companies a')).to_have_count(2)
            click(helper,'All cities')
        click(project(owner),'Remove project hub')
        expect(project(owner)).not_to_contain_text('Vijayawada')
        if fallback:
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
            page.goto(url + '#workspace')
            page.reload()
            page.locator('#content article').first.wait_for()
            if page.get_by_text('Delete demo profile', exact=True).count():
                click(page, 'Delete demo profile')
                expect(page.locator('#feedback')).to_have_text('Profile deleted.')
        browser.close()
print('PASS desktop and mobile collaboration, revisions, credit, cleanup')
