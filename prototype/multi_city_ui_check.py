"""Real commands, index, map and approved multi-city background checks."""
import json,sys
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import BASE,HOME,api,button,submit
from accessibility_check import AXE,RUN,OUT


def check(browser,engine):
    p=browser.new_page(viewport=dict(width=1440,height=900),reduced_motion='reduce')
    p.set_default_timeout(20000)
    errors,actions,requests=[],[],[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    def observe(req):
        requests.append(req.url)
        if req.url==BASE+'workspace' and req.method=='POST':
            actions.append(json.loads(req.post_data))
    dialog=p.locator('#desk-map')
    city=p.locator('#desk-map-city')
    mode=p.locator('#desk-map-mode')
    watch=p.locator('#desk-map-watch')
    editor=p.locator('#editor')
    fields=p.locator('#fields')
    query=p.get_by_role('searchbox',name='Ask your workspace agent')
    rows=dialog.locator('.compare-row')
    names=dialog.locator('.compare-place-name')
    tasks=p.locator('[data-schedule=jobs]')
    def ask(q):
        query.fill(q)
        query.press('Enter')
    def state():return p.request.get(BASE+'referrals').json()
    def inspect(target):
        issues=target.evaluate("""d=>{
          let out=[]
          const box=d.getBoundingClientRect()
          if(d.scrollWidth>d.clientWidth+1||box.left<0||box.right>innerWidth+1)out.push('dialog')
          for(const e of d.querySelectorAll('button:not(.maplibregl-ctrl button,.match-pin),select,.compare-row,.scope-chip')){
            if(!e.offsetWidth || e.closest('.maplibregl-map'))continue
            const r=e.getBoundingClientRect()
            if(r.left<box.left-1||r.right>box.right+1||r.height<32||(!e.matches('select')&&e.scrollWidth>e.clientWidth+2))out.push([e.className,e.textContent.slice(0,30),r.width,e.scrollWidth,e.clientWidth,r.height])
          }
          return out
        }""")
        assert not issues,(p.viewport_size,issues)
    def screenshot(label):
        if engine=='chrome':
            if label in ('1366','night','390'):
                expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=30000)
                expect(p.locator('#desk-atlas .city-labels span').first).to_be_visible(timeout=10000)
            p.screenshot(path=OUT/f'compare-{label}.png')
            results=p.evaluate(RUN)
            assert not results['violations'],results['violations']
    def size(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
    api(p,'start',alias='TravelFox',adult=True,consent=True)
    try:
        api(p,'agent_memory',skill='Flutter',interest='Developer',years=1,project='Private map example',testing='Secret map note')
        p.on('request',observe)
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=30000)
        if engine=='chrome':p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        ask('Watch jobs in Kakinada and Unknown City')
        assert not query.evaluate('e=>e.validity.valid')
        expect(dialog).to_be_hidden()
        ask('Compare Kakinada vs Nellore')
        expect(dialog).to_be_visible()
        expect(names).to_have_text(['Kakinada','Nellore'])
        expect(watch).to_contain_text('Watch 2 cities')
        expect(dialog).not_to_contain_text('Private map example')
        expect(dialog).not_to_contain_text('Secret map note')
        expect(dialog.locator('.compare-insight')).to_contain_text('tie')
        if engine=='chrome':
            expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=30000)
            p.wait_for_function("""()=>[...document.querySelectorAll('#desk-atlas .match-pin')].reduce((n,p)=>n+parseInt(p.textContent),0)===parseInt(document.querySelector('#desk-map-total').textContent)""")
        for w,h in [(320,568),(360,740),(390,844),(430,932),(768,1024),(844,390),(1366,768)]:
            size(w,h)
            inspect(dialog)
            if w in (390,1366):screenshot(str(w))
        first_count=int(rows.first.locator('.compare-place span').inner_text().split()[0])
        names.first.click()
        expect(mode).to_have_value('roles')
        expect(city).to_have_value('Kakinada')
        expect(dialog.locator('#desk-map-list article')).to_have_count(first_count)
        button(dialog,'Back to comparison').click()
        expect(names).to_have_text(['Kakinada','Nellore'])
        rows.last.locator('[data-mode=picks]').click()
        expect(mode).to_have_value('picks')
        expect(city).to_have_value('Nellore')
        expect(dialog.locator('#desk-map-list article')).to_have_count(1)
        button(dialog,'Back to comparison').click()
        extra=dialog.locator('.compare-add')
        for name in ['London','Cape Town','Hyderabad']:extra.select_option(name)
        expect(extra).to_be_disabled()
        expect(rows).to_have_count(5)
        size(320,568)
        inspect(dialog)
        for name in ['Cape Town','London','Hyderabad']:button(dialog,'Remove '+name+' from comparison').click()
        size(390,844)
        button(watch,'Review schedule').click()
        expect(editor.locator('.scope-chip')).to_have_text(['Kakinada','Nellore'])
        expect(fields.locator('[name=city]')).to_be_hidden()
        expect(fields.locator('.scope-more')).to_be_hidden()
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        inspect(editor)
        screenshot('review-390')
        p.keyboard.press('Escape')
        expect(editor).to_be_hidden()
        expect(names).to_have_text(['Kakinada','Nellore'])
        assert not actions and not state()['schedules']
        button(dialog,'Back to filters').click()
        expect(mode).to_have_value('roles')
        dialog.locator('#desk-map-country').select_option('IN')
        city.select_option('Kakinada')
        button(dialog,'Compare cities').click()
        button(dialog,'Back to filters').click()
        expect(city).to_have_value('Kakinada')
        expect(dialog.locator('#desk-map-country')).to_have_value('IN')
        p.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        size(1366,850)
        button(p,'Dark workspace').click()
        ask('Monitor referrals in Nellore, Kakinada and Hyderabad')
        expect(button(watch,'Referrals')).to_have_attribute('aria-pressed','true')
        expect(rows).to_have_count(3)
        screenshot('night')
        button(dialog,'Remove Hyderabad from comparison').click()
        button(watch,'Jobs').click()
        button(watch,'Review schedule').click()
        fields.locator('[name=hours]').select_option('6')
        submit(p)
        expect(dialog).to_be_hidden()
        expect(tasks).to_contain_text('Every 6 hours · Kakinada, Nellore')
        expect(tasks.locator('summary')).to_be_visible(timeout=30000)
        tasks.locator('summary').click()
        expect(tasks.locator('.scope-result')).to_have_count(2)
        expect(tasks.locator('.scope-result').first).to_contain_text('1 matched')
        expect(p.locator('.scout-alerts')).to_contain_text('2 jobs')
        assert len(actions)==1 and set(actions[0]['cities'])=={'Kakinada','Nellore'} and 'city' not in actions[0]
        assert actions[0]['op']=='save_schedule' and actions[0]['confirm'] is True
        button(tasks,'Edit job matches').click()
        expect(button(editor,'Save schedule')).to_be_disabled()
        fields.locator('[name=confirm]').check()
        # Unlike the map, the scheduling control only lists currently indexed cities.
        # Exercise the consent reset with a third eligible city, even as jobs expire.
        extra_city=editor.locator('.scope-more select')
        available=extra_city.locator('option').evaluate_all('options=>options.filter(o=>o.value&&!o.disabled).map(o=>o.value)')
        assert available and not {'Kakinada','Nellore'}.intersection(available),available
        added='Hyderabad' if 'Hyderabad' in available else available[0]
        extra_city.select_option(added)
        expect(editor.locator('.scope-chip')).to_have_count(3)
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        expect(editor).to_contain_text('clears its alerts and history')
        button(editor,'Remove '+added+' from schedule').click()
        expect(button(editor,'Save schedule')).to_be_disabled()
        size(390,844)
        inspect(editor)
        screenshot('edit-390')
        button(editor,'Remove Kakinada from schedule').click()
        expect(fields.locator('[name=city]')).to_have_value('Nellore')
        fields.locator('[name=confirm]').check()
        editor.locator('.scope-more select').select_option('Kakinada')
        expect(fields.locator('[name=confirm]')).not_to_be_checked()
        expect(button(editor,'Save schedule')).to_be_disabled()
        fields.locator('[name=hours]').select_option('1')
        submit(p)
        expect(tasks).to_contain_text('Every hour · Kakinada, Nellore')
        assert len(actions)==2 and not state()['threads']
        assert not any('/api/ai/' in url or '/evidence' in url for url in requests)
        assert not errors,errors
        print('PASS',engine,'comparison, seven sizes, list and pin counts, back navigation, consent, worker alert breakdown, reordering and no model calls')
    finally:
        api(p,'delete')
        p.close()


if __name__=='__main__':
    engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if engine=='chrome' else getattr(pw,engine).launch()
        check(browser,engine)
        browser.close()
