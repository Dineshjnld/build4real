"""Two owner-isolated browser agents negotiate and review real local requests."""
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,BASE,api,button,submit,ORIGIN
from uuid import uuid4
from referrer_review_check import review

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-webgl'])
    guest,host,other=[browser.new_page(viewport={'width':940,'height':740},reduced_motion='reduce') for _ in range(3)]
    created=[]
    errors=[]
    try:
        for page,alias in [(guest,'Demo Maple'),(host,'Demo Cedar'),(other,'Demo Sky')]:
            page.set_default_timeout(45000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            api(page,'start',alias=alias,adult=True,consent=True)
            created.append(page)
        role=next(r for r in guest.request.get(BASE+'referrals/catalog').json()
            if 'Flutter' in r['skills'] and 'Developer' in r['job'] and (r['minimum'] or 0)<=1)
        api(guest,'agent_memory',skill='Flutter',interest='Developer',years=1,project='I built an offline search app.',testing='I tested offline search.',debugging='PRIVATE SECRET')
        api(host,'offer_referral',job=role['job'],listing_key=role['key'],skill='Flutter',years=0,topic='testing')
        api(host,'create',name='Team for Twilio Voice AI Hackathon',brief='Test a voice interface.',task='Build a mobile form',skill='Flutter',minutes=90,done='Mobile test passes',publish=True)
        offer=next(o for o in host.request.get(BASE+'referrals').json()['offers'] if o['mine'])
        denied=guest.request.post(BASE+'meeting',headers=ORIGIN,data={'confirm':True,'session':str(uuid4()),'kind':'referral','id':offer['id']})
        assert denied.status==409,denied.status
        review('b4r_review',offer['id'],True).check_returncode()
        bad=other.request.post(BASE+'meeting',headers=ORIGIN,data={'confirm':True,'session':str(uuid4()),'kind':'referral','id':offer['id']})
        assert bad.status==409,bad.status
        for page in (guest,host):
            page.goto(HOME+'/#world',wait_until='domcontentloaded')
            expect(page.locator('.city-actors.models-ready')).to_be_visible(timeout=90000)
            print('WebGL ready',flush=True)
            if page==guest:
                guest.emulate_media(reduced_motion='no-preference')
                actor=guest.locator('.city-bot').first
                expect(guest.locator('.city-destination')).to_be_visible(timeout=75000)
                start=actor.get_attribute('data-anchor')
                guest.wait_for_function('(v)=>document.querySelector(".city-bot").dataset.anchor!==v',arg=start)
                expect(actor.locator('span')).to_have_text('At stop',timeout=60000)
                print('Automatic walk and arrival passed',flush=True)
                guest.emulate_media(reduced_motion='reduce')
        for category,term in [('Referrals',role['job']),('Hackathons','Twilio Voice AI Hackathon')]:
            for page in (guest,host):
                page.locator('#city-picks').click()
                panel=page.locator('#city-results')
                if page==guest:button(panel,category).click()
                item=panel.locator('article').filter(has_text=term).first
                button(item,'Meet on map' if page==guest else 'Host agent meeting').click()
                view=page.locator('#agent-meeting')
                expect(view).to_contain_text('At virtual meeting point',timeout=45000)
                expect(page.locator('.city-destination')).to_contain_text(term)
                if page==host and category=='Hackathons':view.get_by_label('Negotiation policy').select_option('pair')
                button(view,'Allow negotiation').click()
                if page==guest:expect(view).to_contain_text('Waiting for the other agent',timeout=15000)
            for page in (guest,host):
                view=page.locator('#agent-meeting')
                expect(view).to_contain_text('Agreed in principle',timeout=45000)
                expect(view).to_contain_text('Referral screening' if category=='Referrals' else 'Flutter pair contributor')
                assert 'PRIVATE SECRET' not in view.inner_text()
                expect(view).to_contain_text('countered with 48 h')
            incoming=host.request.get(BASE+'workspace').json()
            team=next(p for p in incoming['projects'] if p['mine'])
            assert not team['requests']
            if category=='Referrals':assert not incoming['referrals']['threads']
            button(guest.locator('#agent-meeting'),'Review referral request' if category=='Referrals' else 'Review role application').click()
            expect(guest.locator('#editor')).to_be_visible()
            if category=='Referrals':
                expect(guest.locator('#fields')).to_contain_text('I built an offline search app.')
                expect(guest.locator('#fields')).not_to_contain_text('PRIVATE SECRET')
            else:
                assert 'pair on the Flutter task' in guest.locator('#fields textarea').input_value()
            submit(guest)
            incoming=host.request.get(BASE+'workspace').json()
            if category=='Referrals':
                t=incoming['referrals']['threads'][0]
                expect(guest).to_have_url(HOME+'/#messages/referrals/'+t['id'])
                assert t['answer']=='I built an offline search app.' and not t['evidence'] and not t['peer']
                rev=guest.request.get(BASE+'referrals').json()['memory']['revision']
                api(guest,'respond_screening',id=t['id'],decision='share',revision=rev,topic='testing')
                for page in (host,guest):api(page,'approve_referral',id=t['id'])
                result=host.request.get(BASE+'referrals').json()['threads'][0]
                assert result['peer']=='Demo Maple' and result['evidence']=='I tested offline search.' and 'PRIVATE SECRET' not in str(result)
                guest.goto(HOME+'/#world',wait_until='domcontentloaded')
                expect(guest.locator('.city-actors.models-ready')).to_be_visible(timeout=90000)
            else:
                p=next(p for p in incoming['projects'] if p['mine'])
                req=p['requests'][0]
                expect(guest).to_have_url(HOME+'/#workspace/projects/'+p['id'])
                expect(guest.locator('.lead-projects')).to_contain_text('pending')
                assert 'pair on the Flutter task' in req['note'] and req['state']=='pending'
                api(host,'accept',id=p['id'],revision=p['revision'],request=req['id'])
                assert next(p for p in guest.request.get(BASE+'workspace').json()['projects'] if p['id']==team['id'])['stage']=='active'
                guest.reload(wait_until='domcontentloaded')
                guest.locator('.lead-projects').get_by_role('link',name='Open team discussion').click()
                expect(guest).to_have_url(HOME+'/#messages/team/'+req['id'])
                expect(guest.get_by_label('Discussion project')).to_have_value(p['id'])
            print(category,'passed',flush=True)
            if host.locator('#agent-meeting').is_visible():button(host.locator('#agent-meeting'),'Close').click()
        assert not errors,errors
        print('PASS eligibility, presence, proposal, counter, acceptance, approved screening, mutual referral and team membership')
    finally:
        for page in created:api(page,'delete')
        browser.close()
