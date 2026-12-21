"""Exercise owner-only schedules, review links, live notifications and revocation."""
import json
import sys
from playwright.sync_api import sync_playwright,expect
from accessibility_check import AXE,RUN,OUT
from screening_ui_check import HOME,BASE,api,button,submit


def run(browser,engine):
    p=browser.new_page(viewport=dict(width=1440,height=1080),reduced_motion='reduce')
    provider=browser.new_context()
    errors,calls,created,results=[],[],[],{}
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:calls.append(r.url))
    p.set_default_timeout(20000)
    try:
        for session,alias in ((p,'Demo seeker'),(provider,'Demo referrer')):
            api(session,'start',alias=alias,adult=True,consent=True)
            created.append(session)
        source=next(r for r in p.request.get(BASE+'referrals/catalog').json()
                    if r['job'].endswith(' · Kakinada') and 'Flutter' in r['skills'])
        api(provider,'offer_referral',job=source['job'],skill='Flutter',listing_key=source['key'],years=0)
        api(p,'agent_memory',skill='Flutter',interest='Developer',years=1,project='Fictional schedule test',
            testing='Synthetic note that must stay out of alerts')
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=22000)
        button(p,'Access').click()
        fields=p.locator('#fields')
        checks=p.locator('.scout-schedules')
        jobs=p.locator('[data-schedule=jobs]')
        offers=p.locator('[data-schedule=referrals]')
        panel=p.locator('.refpanel')
        expect(checks).to_be_visible()
        button(p,'Schedule job matches').click()
        expect(fields.locator('[name=hours]')).to_have_value('24')
        expect(fields.locator('[name=city]')).to_have_value('')
        fields.locator('[name=city]').select_option('Kakinada')
        fields.locator('[name=hours]').select_option('6')
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        submit(p)
        expect(jobs).to_contain_text('Every 6 hours')
        expect(jobs.locator('.scout-log')).to_be_visible(timeout=23000)
        expect(p.locator('.scout-alerts')).to_contain_text('1 job')
        button(p,'Schedule referral matches').click()
        submit(p)
        expect(offers.locator('.scout-log')).to_be_visible(timeout=23000)
        expect(p.locator('.scout-alerts')).to_contain_text('1 referral')
        expect(checks).not_to_contain_text('Synthetic note')
        expect(p.locator('#content')).not_to_contain_text('Demo referrer')
        expect(p.locator('.scout-alerts')).not_to_contain_text('Fictional schedule test')
        jobs.locator('summary').click()
        expect(jobs.locator('ol')).to_contain_text('1 new of 1')
        expect(jobs.locator('ol')).to_contain_text('ms')
        expect(jobs.locator('.scout-log')).to_contain_text('Latest source check')
        if engine=='chrome':
            p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        for width,height in ((1440,1000),(1280,720),(1024,768),(844,390),(768,1024),(390,844),(320,568)):
            p.set_viewport_size(dict(width=width,height=height))
            p.wait_for_function('width=>innerWidth===width',arg=width)
            p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
            issues=p.evaluate("""() => {
               const errors=[]
               if(document.documentElement.scrollWidth>innerWidth+1)errors.push(['page',document.documentElement.scrollWidth,innerWidth])
               for(const el of document.querySelectorAll('.scout-schedules button,.scout-alerts button,.schedule-card')){
                   const r=el.getBoundingClientRect()
                   if(el.scrollWidth>el.clientWidth+1 || r.height<32 || r.left<0 || r.right>innerWidth+1)
                       errors.push([el.className||el.innerText,el.scrollWidth,el.clientWidth,r.x,r.width,r.height])
               }
               return errors
            }""")
            if issues:
                p.screenshot(path=OUT/f'schedule-issue-{engine}-{width}.png',full_page=True)
            assert not issues,(width,issues)
            if width in (1440,390) and engine=='chrome':
                for theme in ('light','dark'):
                    p.evaluate('scrollTo(0,0)')
                    results[f'{width}-{theme}']=p.evaluate(RUN)
                    if width==1440:
                        p.screenshot(path=OUT/f'schedules-{theme}-{width}.png')
                    else:
                        checks.screenshot(path=OUT/f'schedules-{theme}-{width}.png')
                    p.locator('#workspace-theme').click()
        p.set_viewport_size(dict(width=390,height=844))
        button(p,'View alerts').click()
        expect(panel).to_contain_text('Scheduled matches')
        expect(panel).to_contain_text('2 unread alerts across 1 opening')
        expect(panel.locator('.scheduled-result')).to_have_count(1)
        expect(panel.locator('.scheduled-result')).to_contain_text('Referral available')
        expect(panel).to_contain_text('Knight21 Digi Hub')
        expect(panel.locator('.role-row a').first).to_have_attribute('href',source['source'])
        if engine=='chrome':
            results['alerts-390']=p.evaluate(RUN)
            panel.screenshot(path=OUT/'scheduled-alerts-390.png')
        button(p,'Review match').click()
        expect(fields).to_contain_text('Fictional schedule test')
        p.keyboard.press('Escape')
        assert not p.request.get(BASE+'referrals').json()['threads']
        button(p,'Mark 2 read').click()
        expect(panel).to_contain_text('No unread matches')
        button(p,'Manage schedules').click()
        button(p,'Pause job matches').click()
        submit(p)
        expect(jobs).to_contain_text('Paused by you')
        button(p,'Resume job matches').click()
        submit(p)
        expect(jobs.locator('summary')).to_contain_text('0 new',timeout=23000)
        button(p,'Edit job matches').click()
        expect(fields.locator('[name=city]')).to_have_value('Kakinada')
        expect(button(p,'Save schedule')).to_be_disabled()
        fields.locator('[name=city]').select_option('Nellore')
        submit(p)
        expect(jobs).to_contain_text('Nellore')
        expect(jobs.locator('.scout-log')).to_be_visible(timeout=23000)
        expect(panel).to_contain_text('Tech Minds')
        field=p.get_by_role('searchbox',name='Ask your workspace agent')
        field.fill('Show my alerts')
        field.press('Enter')
        expect(panel).to_contain_text('Tech Minds')
        button(p,'Edit job matches').click()
        fields.locator('[name=city]').select_option('')
        submit(p)
        cards=panel.locator('.scheduled-result')
        expect(cards).to_have_count(2,timeout=23000)
        expect(panel).to_contain_text('2 unread alerts across 2 openings')
        remaining=cards.nth(1).locator('a').first.get_attribute('href')
        cards.first.get_by_role('button',name='Mark this opening read').click()
        expect(cards).to_have_count(1)
        expect(cards.locator('a').first).to_have_attribute('href',remaining)
        expect(panel).to_contain_text('1 unread alert across 1 opening')
        for kind in ('referral','job'):
            button(p,'Remove '+kind+' matches').click()
            submit(p)
            expect(button(p,'Schedule '+kind+' matches')).to_be_visible()
        snap=p.request.get(BASE+'referrals').json()
        assert not snap['schedules'] and not snap['alerts'] and not snap['threads']
        assert not errors and not any('/api/ai/' in url or 'referrals/evidence' in url for url in calls),errors
        if results:
            (OUT/'schedules-a11y.json').write_text(json.dumps(results,indent=2),encoding='utf8')
            assert not any(r['violations'] for r in results.values()),'Review schedules-a11y.json'
        print('PASS',engine,'live alerts, controls, history, seven layouts, private matching and no autonomous writes to introductions')
    finally:
        for member in created:
            api(member,'delete')
        provider.close()
        p.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        run(b,engine)
        b.close()
