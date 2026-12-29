"""Private opportunity scout, synthetic local profiles and real database."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,BASE,api,button,submit

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-webgl'])
    user,peer=[browser.new_page(reduced_motion='reduce',viewport={'width':1000,'height':740}) for _ in range(2)]
    created=[]
    errors=[]
    try:
        for page,alias in [(user,'Demo Maple'),(peer,'Demo Cedar')]:
            page.on('pageerror',lambda e:errors.append(str(e)))
            api(page,'start',alias=alias,adult=True,consent=True)
            created.append(page)
        catalog=user.request.get(BASE+'referrals/catalog').json()
        role=next(r for r in catalog if 'Flutter' in r['skills'] and 'Developer' in r['job'] and (r['minimum'] or 0)<=1)
        project='I built a mobile search tool with offline filtering.'
        secret='Unrelated private testing answer'
        api(user,'agent_memory',skill='Flutter',interest='Developer',years=1,project=project,testing=secret)
        api(peer,'create',name='Team for Twilio Voice AI Hackathon',brief='Test a voice interface.',task='Build a mobile form',skill='Flutter',minutes=90,done='Mobile test passes',publish=True)
        user.goto(HOME+'/#world',wait_until='domcontentloaded')
        expect(user.locator('.city-actors.models-ready')).to_be_visible(timeout=90000)
        user.locator('#city-picks').click()
        panel=user.locator('#city-results')
        expect(panel).to_contain_text('open offers',timeout=30000)
        api(peer,'offer_referral',job=role['job'],listing_key=role['key'],skill='Flutter',years=0,topic='testing')
        expect(panel).to_contain_text(role['job'],timeout=30000)
        expect(panel).to_contain_text('Ranked in this browser',timeout=30000)
        button(panel,'Events').click()
        expect(panel).to_contain_text('Eligibility checks')
        assert not user.request.get(BASE+'referrals').json()['threads']
        assert secret not in panel.inner_text() and project not in panel.inner_text()
        for tab in ['Hackathons','Competitions']:
            button(panel,tab).click()
            expect(panel).to_contain_text('Confirm eligibility')
            print(tab,panel.locator('article').count(),flush=True)
        button(panel,'Hackathons').click()
        button(panel,'Review team introduction').first.click()
        expect(user.locator('#fields textarea')).to_have_value('I can help with Flutter. Can we coordinate on Build a mobile form?')
        user.keyboard.press('Escape')
        button(panel,'Referrals').click()
        button(panel,'Review introduction').first.click()
        expect(user.locator('#fields')).to_contain_text(project)
        expect(user.locator('#fields')).not_to_contain_text(secret)
        assert not user.request.get(BASE+'referrals').json()['threads']
        submit(user)
        threads=peer.request.get(BASE+'referrals').json()['threads']
        assert len(threads)==1 and threads[0]['answer']==project and secret not in str(threads)
        user.evaluate("location.hash='world'")
        expect(user.locator('#city-picks')).to_contain_text('requests',timeout=30000)
        user.locator('#city-picks').click()
        expect(panel).to_contain_text('Screening question available',timeout=20000)
        assert not errors,errors
        print('PASS live referral discovery, private preview, approved introduction and event categories')
    finally:
        for page in created:api(page,'delete')
        browser.close()
