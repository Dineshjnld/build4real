"""Exercise private project import, skill selection, consent and an indexed introduction."""
import json
import sys
import fitz
from playwright.sync_api import sync_playwright,expect
from accessibility_check import AXE,RUN,OUT
from screening_ui_check import HOME,BASE,api,button,submit

def make_pdf(summary,omitted,pages=1):
    with fitz.open() as doc:
        p=doc.new_page()
        p.insert_text((36,50),summary,fontsize=12)
        p.insert_text((36,78),omitted,fontsize=12)
        p.insert_text((36,100),'Hidden hidden@example.org',fontsize=12)
        p.insert_link({'kind':fitz.LINK_URI,'from':fitz.Rect(36,40,405,52),'uri':'https://example.invalid/resume'})
        for _ in range(pages-1):doc.new_page()
        return dict(name='local-only-resume.pdf',mimeType='application/pdf',buffer=doc.tobytes())


def check(browser,engine):
    page=browser.new_page(viewport=dict(width=1440,height=960),reduced_motion='reduce')
    provider=browser.new_context()
    p=page
    p.set_default_timeout(22000)
    errors,created,calls,audits=[],[],[],{}
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.context.on('request',lambda r:calls.append((r.method,r.url,r.post_data or '')))
    library=p.locator('.skill-library')
    inspector=library.locator('.skill-inspector')
    row=library.locator('[data-skill=Flutter]')
    fields=p.locator('#fields')
    editor=p.locator('#editor')
    panel=p.locator('.refpanel')
    skill=lambda name:fields.locator('[name='+name+']')
    summary='I built a Flutter app that works without a network.'
    note='I ran the search tests on a disconnected phone.'
    omitted='This sentence must never be uploaded.'
    def layout(w,h):
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_function('w=>innerWidth===w',arg=w)
        p.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
        issues=p.evaluate("""()=>{
         const errors=[]
         if(document.documentElement.scrollWidth>innerWidth+1)errors.push(['document',innerWidth,document.documentElement.scrollWidth])
         const editor=document.getElementById('editor')
         const selector=editor.open?'#editor,#editor button,#editor input:not([type=file]),#editor select,#editor textarea':
           '.skill-library,.scout-top,.scout-top button,.skill-library button,.skill-row strong,.skill-inspector'
         for(const el of document.querySelectorAll(selector)){
           if(!el.offsetWidth)continue
           const b=el.getBoundingClientRect()
           if(el.scrollWidth>el.clientWidth+1&&el.clientWidth>0&&el.tagName!=='INPUT'||b.left<0||b.right>innerWidth+1||el.tagName==='BUTTON'&&b.height<32)
            errors.push([el.className||el.tagName,b.x,b.width,el.scrollWidth,el.clientWidth,b.height])
         }
         return errors
        }""")
        if issues:p.screenshot(path=OUT/f'skills-issue-{engine}-{w}.png')
        assert not issues,(w,issues)
    def audit(name):
        if engine=='chrome':
            audits[name]=p.evaluate(RUN)
            p.screenshot(path=OUT/f'skills-{name}.png')
    try:
        for member,name in ((p,'Demo seeker'),(provider,'Demo provider')):
            api(member,'start',alias=name,adult=True,consent=True)
            created.append(member)
        role=next(r for r in p.request.get(BASE+'referrals/catalog').json() if 'Flutter' in r['skills'] and r['job'].endswith(' · Kakinada'))
        api(provider,'offer_referral',job=role['job'],skill='Flutter',listing_key=role['key'],years=1,topic='testing')
        api(p,'agent_memory',skill='Python',interest='Developer',years=7,project='Primary project only',testing='Wrong skill answer')
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        expect(p.locator('#inbox-sync')).to_have_text('Live inbox',timeout=30000)
        if engine=='chrome':
            p.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
        button(p,'Skills').click()
        expect(library).to_be_visible()
        expect(button(p,'Review match')).to_have_count(0)
        button(library,'Add skill').click()
        skill('skill').select_option('Flutter')
        skill('years').fill('1')
        skill('source').select_option('resume')
        file_input=fields.locator('[type=file]')
        file_input.set_input_files(dict(name='fictional.txt',mimeType='text/plain',
                buffer=('\n'.join([omitted,summary,'Never show hidden@example.org'])).encode()))
        picker=fields.get_by_role('combobox',name='Résumé excerpt')
        expect(picker.locator('option')).to_have_count(3)
        picker.select_option(summary)
        expect(skill('project')).to_have_value(summary)
        expect(picker).to_be_hidden()
        assert not any('/pdfjs/' in url for _,url,_ in calls)
        skill('project').fill('')
        file_input.set_input_files(make_pdf(summary,omitted,11))
        expect(fields).to_contain_text('Could not read this file',timeout=27000)
        expect(picker).to_be_hidden()
        file_input.set_input_files(make_pdf(summary,omitted))
        expect(picker.locator('option')).to_have_count(3,timeout=22000)
        expect(skill('project')).to_have_value('')
        picker.select_option(summary)
        expect(skill('project')).to_have_value(summary)
        expect(skill('confirm')).not_to_be_checked()
        assert any('pdf.worker.min.mjs' in url for _,url,_ in calls),[url for _,url,_ in calls if 'pdfjs' in url]
        fields.locator('summary').click()
        if '--missing-note' not in sys.argv:skill('testing').fill(note)
        skill('debugging').fill('An unrelated note')
        layout(320,568)
        audit('editor-320')
        submit(p)
        expect(row).to_have_attribute('aria-pressed','true')
        expect(inspector).to_contain_text('1 year')
        expect(inspector.locator('.skill-metrics b').last).to_have_text('1')
        expect(library.locator('.skill-companions')).to_contain_text('Listed with Flutter')
        suggestion=library.locator('.skill-frequency button').first
        suggested=suggestion.locator('..').locator('span').first.inner_text()
        suggestion.click()
        expect(skill('skill')).to_have_value(suggested)
        expect(skill('project')).to_have_value('')
        expect(skill('confirm')).not_to_be_checked()
        p.keyboard.press('Escape')
        expect(editor).to_be_hidden()
        expect(library).not_to_contain_text(note)
        expect(button(p,'Review match')).to_be_visible()
        for w,h in ((1440,960),(1366,768),(1280,720),(1024,768),(844,390),(768,1024),(600,850),(390,844),(360,780),(320,568)):
            layout(w,h)
            if w in (1440,390) and engine=='chrome':
                for theme in ('light','dark'):
                    p.evaluate('scrollTo(0,0)')
                    audit(f'{theme}-{w}')
                    p.locator('#workspace-theme').click()
        button(inspector,'Pause').click()
        submit(p)
        expect(row).to_contain_text('Paused')
        expect(button(p,'Review match')).to_have_count(0)
        button(inspector,'Resume').click()
        submit(p)
        expect(button(p,'Review match')).to_be_visible()
        button(library,'Add skill').click()
        skill('source').select_option('github')
        skill('repository').fill('octocat/Hello-World')
        lookup=button(fields,'Check repository')
        expect(lookup).to_be_disabled()
        expect(fields.locator('.skill-import input[type=checkbox]')).not_to_be_checked()
        layout(390,844)
        if engine=='chrome' and '--github' in sys.argv:
            fields.locator('.skill-import input[type=checkbox]').check()
            lookup.click()
            expect(fields).to_contain_text('does not verify authorship',timeout=16000)
            audit('github-390')
        p.keyboard.press('Escape')
        expect(editor).to_be_hidden()
        button(p,'Review match').click()
        expect(fields).to_contain_text(summary)
        expect(fields).to_contain_text('Résumé excerpt')
        expect(fields).not_to_contain_text('Primary project')
        expect(fields).not_to_contain_text(note)
        submit(p)
        button(p,'Preview answer').click()
        if '--missing-note' in sys.argv:
            button(p,'Add private note').click()
            expect(fields).to_contain_text('Flutter')
            expect(fields).not_to_contain_text('Wrong skill answer')
            skill('body').fill(note)
            submit(p)
            assert not provider.request.get(BASE+'referrals').json()['threads'][0]['evidence']
            button(p,'Preview answer').click()
        expect(fields).to_contain_text(note)
        expect(fields).not_to_contain_text('Wrong skill answer')
        expect(fields).not_to_contain_text('An unrelated note')
        submit(p)
        def peer():return provider.request.get(BASE+'referrals').json()['threads'][0]
        assert peer()['evidence']==note and peer()['answer']==summary and peer()['years']==1
        button(p,'Skills').click()
        library.locator('[data-skill=Python]').click()
        button(library,'Edit primary profile').click()
        expect(button(editor,'Save preferences')).to_be_disabled()
        expect(skill('skill').locator('option[value=Flutter]')).to_have_count(0)
        skill('interest').fill('App Developer')
        expect(fields.locator('.schedule-change-warning')).to_be_hidden()
        skill('confirm').check()
        skill('years').fill('8')
        expect(skill('confirm')).not_to_be_checked()
        expect(fields.locator('.schedule-change-warning')).to_be_visible()
        skill('years').fill('7')
        expect(fields.locator('.schedule-change-warning')).to_be_hidden()
        submit(p)
        expect(row).to_be_visible()
        assert peer()['evidence']==note and peer()['answer']==summary
        button(library,'Edit primary profile').click()
        expect(skill('interest')).to_have_value('App Developer')
        skill('project').fill('A different private Python project')
        expect(fields.locator('.schedule-change-warning')).to_be_visible()
        skill('confirm').scroll_into_view_if_needed()
        audit('edit-warning-390')
        submit(p)
        assert peer()['evidence']==note and peer()['answer']==summary
        row.click()
        button(inspector,'Edit project').click()
        expect(fields).to_contain_text('withdraws this project')
        skill('project').fill('Private replacement project')
        submit(p)
        assert peer()['removed'] and peer()['answer'] is None and peer()['evidence'] is None
        button(inspector,'Remove').click()
        submit(p)
        expect(row).to_have_count(0)
        assert not errors,errors
        assert all(omitted not in body and 'hidden@example.org' not in body and '/api/ai/' not in url for _,url,body in calls)
        assert all('local-only-resume' not in body and '%PDF-' not in body and url.startswith(('http://127.0.0.1:','blob:','data:')) for _,url,body in calls)
        lookups=[json.loads(body) for _,url,body in calls if url==BASE+'skills/repository']
        assert len(lookups)==int(engine=='chrome' and '--github' in sys.argv)
        assert not lookups or set(lookups[0])=={'repository','revision','confirm'}
        if audits:
            (OUT/'skills-a11y.json').write_text(json.dumps(audits,indent=2),encoding='utf8')
            assert not any(row['violations'] for row in audits.values()),'Review skills-a11y.json'
        print('PASS',engine,'10 sizes, local excerpt, correct skill and note, pause, consent, disclosure, replacement and deletion')
    finally:
        for member in created:api(member,'delete')
        provider.close()
        p.close()


if __name__=='__main__':
    name=next((v for v in sys.argv[1:] if not v.startswith('--')),'chrome')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome') if name=='chrome' else getattr(pw,name).launch()
        check(browser,name)
        browser.close()
