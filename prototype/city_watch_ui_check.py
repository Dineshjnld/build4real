"""Confirm read-only city intent, map handoff, edit boundaries and access checks."""
import json
import sys
from playwright.sync_api import sync_playwright,expect
from accessibility_check import AXE,RUN,OUT
from screening_ui_check import HOME,BASE,api,button,submit


def check(browser,engine):
    p=browser.new_page(viewport=dict(width=1440,height=930),reduced_motion='reduce')
    p.set_default_timeout(22000)
    calls,errors,results=[],[],{}
    p.on('request',lambda r:calls.append((r.url,r.method,r.post_data or '')))
    p.on('pageerror',lambda e:errors.append(str(e)))
    dialog=p.locator('#desk-map')
    watch=p.locator('#desk-map-watch')
    field=p.get_by_role('searchbox',name='Ask your workspace agent')
    city=p.locator('#desk-map-city')
    editor=p.locator('#editor')
    fields=p.locator('#fields')
    jobs=p.locator('[data-schedule=jobs]')
    def ask(text):
        field.fill(text)
        field.press('Enter')
    def snapshot():
        return p.request.get(BASE+'referrals').json()
    def layout(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_function('w=>innerWidth===w',arg=w)
        p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
        issues=dialog.evaluate("""d=>{
          const rect=d.getBoundingClientRect(),issues=[]
          if(d.scrollWidth>d.clientWidth+1||rect.left<0||rect.right>innerWidth+1)issues.push(['map',d.scrollWidth,d.clientWidth])
          for(const mark of d.querySelectorAll('.role-logo')){
           if(parseFloat(getComputedStyle(mark,'::after').width)>mark.offsetWidth+1)issues.push(['uncontained highlight'])
          }
          for(const el of d.querySelectorAll('#desk-map-watch button,#desk-map-list article,.desk-map-controls label,.desk-map-head button')){
           if(!el.clientWidth)continue
           const r=el.getBoundingClientRect()
           if(r.left<rect.left-1||r.right>rect.right+1||el.scrollWidth>el.clientWidth+1||r.height<32)
             issues.push([el.tagName,el.className,r.x,r.width,el.scrollWidth,el.clientWidth,r.height])
          }
          return issues
        }""")
        assert not issues,(w,issues)
    api(p,'start',alias='Demo city watcher',adult=True,consent=True)
    try:
        api(p,'agent_memory',skill='Flutter',interest='Developer',years=1,project='Fictional example',
            testing='Hidden example only')
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=30000)
        ask('Watch jobs in Unindexedville')
        expect(dialog).not_to_be_visible()
        assert 'current job index' in field.evaluate('e=>e.validationMessage')
        ask('Watch jobs in Kakinada')
        expect(watch).to_be_visible()
        expect(city).to_have_value('Kakinada')
        expect(p.locator('#desk-map-country')).to_have_value('IN')
        expect(watch).to_contain_text('Watch Kakinada')
        expect(button(watch,'Jobs')).to_have_attribute('aria-pressed','true')
        expect(dialog).not_to_contain_text('Hidden example')
        expect(dialog).not_to_contain_text('Fictional example')
        if engine=='chrome':
            p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
            expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=30000)
        for w,h in ((1440,930),(1280,720),(1024,768),(844,390),(768,1024),(390,844),(320,568)):
            layout(w,h)
            if w in (1440,390) and engine=='chrome':
                results[str(w)]=p.evaluate(RUN)
                p.screenshot(path=OUT/f'city-watch-{w}.png')
        button(watch,'Review schedule').click()
        expect(fields.locator('[name=city]')).to_have_value('Kakinada')
        expect(fields.locator('[name=city]')).to_be_disabled()
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        if engine=='chrome':
            results['confirm']=p.evaluate(RUN)
        p.keyboard.press('Escape')
        expect(editor).to_be_hidden()
        expect(dialog).to_be_visible()
        expect(city).to_have_value('Kakinada')
        assert not snapshot()['schedules']
        assert not any(url==BASE+'workspace' and method=='POST' for url,method,_ in calls)
        button(watch,'Referrals').click()
        expect(watch).to_contain_text('referral offers')
        button(watch,'Review schedule').click()
        expect(editor).to_contain_text('Schedule referral checks')
        p.keyboard.press('Escape')
        button(watch,'Jobs').click()
        button(watch,'Review schedule').click()
        fields.locator('[name=hours]').select_option('6')
        submit(p)
        expect(dialog).to_be_hidden()
        expect(jobs).to_be_visible()
        expect(jobs).to_contain_text('Every 6 hours · Kakinada')
        expect(jobs.locator('.scout-log')).to_be_visible(timeout=26000)
        expect(p.locator('.scout-alerts')).to_contain_text('1 job')
        p.locator('#workspace-theme').click()
        ask('Monitor referrals in Nellore')
        expect(button(watch,'Referrals')).to_have_attribute('aria-pressed','true')
        button(watch,'Jobs').click()
        expect(watch).to_contain_text('Every 6 hours · Kakinada')
        layout(390,844)
        if engine=='chrome':
            expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=30000)
            results['night']=p.evaluate(RUN)
            p.screenshot(path=OUT/'city-watch-dark-390.png')
        button(watch,'Review change').click()
        expect(editor).to_contain_text('schedule for Kakinada and clears its alerts and history')
        fields.locator('[name=confirm]').check()
        fields.locator('[name=hours]').select_option('1')
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        p.keyboard.press('Escape')
        expect(city).to_have_value('Nellore')
        city.select_option('Kakinada')
        button(watch,'Jobs').click()
        button(watch,'Edit schedule').click()
        expect(button(editor,'Save schedule')).to_be_disabled()
        p.keyboard.press('Escape')
        p.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        s=snapshot()
        assert s['schedules']['jobs']['city']=='Kakinada' and len(s['alerts'])==1
        assert not s['threads'] and not any('/api/ai/' in url or '/evidence' in url for url,_,_ in calls)
        saved=[json.loads(body) for url,method,body in calls if url==BASE+'workspace' and method=='POST']
        assert len(saved)==1 and saved[0]['op']=='save_schedule' and saved[0]['confirm']
        api(p,'set_tool',tool='jobs',enabled=False,revision=s['memory']['revision'])
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=30000)
        ask('Watch jobs in Kakinada')
        expect(watch).to_contain_text('enable this tool')
        expect(watch.locator('.primary')).not_to_be_visible()
        assert not errors,errors
        if results:
            (OUT/'city-watch-a11y.json').write_text(json.dumps(results,indent=2),encoding='utf8')
            assert not any(r['violations'] for r in results.values()),'Review city-watch-a11y.json'
        print('PASS',engine,'seven layouts, city watch, scoped consent, cancellation, tool revocation, no outreach')
    finally:
        api(p,'delete')
        p.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        check(browser,engine)
        browser.close()
