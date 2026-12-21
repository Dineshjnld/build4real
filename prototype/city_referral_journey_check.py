"""Follow a city watch through the real local worker, two approvals and chat."""
import json
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,BASE,api,button,submit
from accessibility_check import OUT


def run(browser):
    created,errors,calls=[],[],[]
    evidence='I tested offline search with an empty cache and a disconnected phone.'
    secret='Unrelated synthetic debugging note'
    project='I built a Flutter library finder with an offline search index.'
    member,provider=[browser.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce')
                     for w,h in [(1366,850),(390,844)]]
    try:
        for p,alias in ((member,'Scout Demo'),(provider,'Guide Demo')):
            p.set_default_timeout(20000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda r:calls.append((r.url,r.method,r.post_data or '')))
            api(p,'start',alias=alias,adult=True,consent=True)
            created.append(p)
        role=next(r for r in member.request.get(BASE+'referrals/catalog').json()
                  if r['job'].endswith(' · Kakinada') and 'Flutter' in r['skills'])
        api(provider,'offer_referral',job=role['job'],skill='Flutter',listing_key=role['key'],years=0,topic='testing')
        api(member,'agent_memory',skill='Flutter',interest='Developer',years=1,
            project=project,testing=evidence,debugging=secret)
        for p in created:
            p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
            expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=30000)
        search=member.get_by_role('searchbox',name='Ask your workspace agent')
        search.fill('Map my referrals')
        search.press('Enter')
        atlas=member.locator('#desk-atlas')
        expect(atlas).to_have_attribute('data-ready','true',timeout=30000)
        atlas.locator('.match-pin').filter(has_text='Kakinada').click()
        watch=member.locator('#desk-map-watch')
        expect(button(watch,'Referrals')).to_have_attribute('aria-pressed','true')
        button(watch,'Review schedule').click()
        expect(member.locator('#editor')).to_contain_text('Schedule referral checks')
        submit(member)
        expect(member.locator('.scout-alerts')).to_contain_text('1 referral',timeout=30000)
        assert not member.request.get(BASE+'referrals').json()['threads']
        button(member,'View alerts').click()
        card=member.locator('.scheduled-result')
        expect(card).to_contain_text('Referral available')
        expect(card.locator('a').first).to_have_attribute('href',role['source'])
        expect(card).not_to_contain_text(project)
        expect(card).not_to_contain_text(evidence)
        expect(card).not_to_contain_text('Guide Demo')
        button(card,'Review match').click()
        preview=member.locator('#fields')
        expect(preview).to_contain_text(project)
        expect(preview).not_to_contain_text(evidence)
        submit(member)
        incoming=provider.locator('.refpanel')
        thread=member.locator('.refpanel')
        expect(incoming).to_contain_text('Waiting for a reply',timeout=20000)
        expect(incoming).not_to_contain_text(evidence)
        expect(incoming).not_to_contain_text('Scout Demo')
        button(member,'Preview answer').click()
        expect(preview).to_contain_text(evidence)
        expect(preview).not_to_contain_text(secret)
        submit(member)
        expect(incoming).to_contain_text(evidence,timeout=20000)
        expect(incoming).not_to_contain_text(secret)
        incoming.screenshot(path=OUT/'journey-review-phone.png')
        button(provider,'Approve introduction').click()
        submit(provider)
        expect(thread).to_contain_text('Other member approved',timeout=20000)
        expect(thread).not_to_contain_text('Guide Demo')
        expect(incoming).not_to_contain_text('Scout Demo')
        for p in created:
            expect(button(p,'Write message')).to_have_count(0)
        button(member,'Approve introduction').click()
        submit(member)
        expect(thread).to_contain_text('Guide Demo')
        expect(incoming).to_contain_text('Scout Demo',timeout=20000)
        button(provider,'Write message').click()
        provider.locator('#fields [name=body]').fill('Can we review the Flutter role together?')
        submit(provider)
        expect(thread).to_contain_text('Guide Demo — Can we review the Flutter role together?',timeout=20000)
        thread.screenshot(path=OUT/'journey-chat-laptop.png')
        member.once('dialog',lambda d:d.accept())
        button(member,'Close request').click()
        expect(incoming).not_to_contain_text(evidence,timeout=20000)
        expect(button(provider,'Write message')).to_have_count(0)
        actions=[]
        for url,method,body in calls:
            assert url.startswith(('http://127.0.0.1:','blob:','data:')) and '/api/ai/' not in url
            assert secret not in body and evidence not in body
            if url==BASE+'workspace' and method=='POST':
                action=json.loads(body)
                assert action['confirm'] is True
                actions.append(action['op'])
        assert actions[:3]==['save_schedule','request_referral','respond_screening']
        assert len(actions)==7,actions
        assert not errors,errors
        print('PASS map pin, scheduled referral, authorized note, independent approvals, private message and withdrawal',actions)
    finally:
        for p in created:
            api(p,'delete')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        run(browser)
        browser.close()
