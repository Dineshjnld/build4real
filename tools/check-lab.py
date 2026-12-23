"""Local browser integration, guest data only. Start the Rust server first."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json
import sys
network=Path(__file__).resolve().parents[1]/'prototype'/'build4real.network.json'
declared={t['name']:t.get('tools',[]) for t in json.loads(network.read_text(encoding='utf8'))['tools']}
base='http://127.0.0.1:'+(sys.argv[1] if len(sys.argv)>1 else '8746')+'/#'
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.set_default_navigation_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def go(route):
        if page.url=='about:blank':page.goto(base+route,wait_until='domcontentloaded')
        else:
            direct=page.locator(f'#primary-links a[href="#{route}"]')
            if direct.count():direct.click()
            else:
                page.locator('#more-trigger').click()
                page.locator(f'#more-views a[href="#{route}"]').click()
        page.wait_for_selector('body[data-screen="'+route+'"]')
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    go('referrals')
    click('Try 20 demo agents')
    page.locator('.ref-modes button').first.click()
    page.get_by_label('Referrer availability').select_option('Paused')
    click('Run screening')
    expect(page.locator('.ref-next')).to_contain_text('paused')
    page.get_by_label('Referrer availability').select_option('Accepting')
    page.get_by_label('Testing evidence').select_option('Missing')
    click('Run screening')
    expect(page.locator('.ref-next')).to_contain_text('saved testing note')
    page.get_by_label('Testing evidence').select_option('Saved note')
    for label in ['Run screening','Share sample answer','Candidate approves','Referrer approves']:
        click(label)
    expect(page.locator('.ref-next')).to_contain_text('Both people approved')
    go('mission')
    page.wait_for_selector('.mc-strip')
    expect(page.locator('#content')).to_contain_text('Practice · Candidate approves')
    expect(page.locator('.mc-map-title')).to_contain_text(f'{len(declared)} / {len(declared)} nodes verified',timeout=30000)
    order=['navigator',*[node for agent in declared['navigator'] for node in [agent,*declared[agent]]]]
    assert page.locator('.mc-cells button').evaluate_all('nodes=>nodes.map(n=>n.dataset.node)')==order
    expect(page.locator('.mc-cells button[data-valid=true]')).to_have_count(len(declared))
    # Exercise the runtime's real span format without writing to the page trace or calling a provider.
    calls=page.evaluate("""async()=>{
        const {TraceBus}=await import('/runtime/trace.js')
        const {traceCalls}=await import('/assets/mission-traces.js')
        const bus=new TraceBus()
        for(const [agent,tool,mock] of [['referral_guide','website_read_referral_example',true],['project_lead','website_read_project_brief',false]]){
            const root=bus.start('run',{input:'private test prompt'})
            const parent=bus.start('agent',{agent:'navigator',parent:root})
            const model=bus.start('model_call',{mock,parent})
            bus.end(model)
            const wrapper=bus.start('tool',{tool:agent,parent})
            const delegate=bus.start('agent',{agent,parent:wrapper})
            const read=bus.start('tool',{tool,parent:delegate,args:{text:'private test prompt'}})
            for(const id of [read,delegate,wrapper,parent,root])bus.end(id)
        }
        return traceCalls(bus)
    }""")
    assert len(calls)==8 and 'private test prompt' not in str(calls)
    for agent,tool,demo in [('Referral guide','Sample question',True),('Project lead','Project brief',False)]:
        assert [(c['from'],c['to']) for c in calls if c['demo']==demo]==[
            (agent,tool),('Navigator',agent),('Navigator','Model'),('Ask AI','Navigator')]
    for node in page.locator('.mc-cells button').all():
        node.click()
        expect(node).to_have_attribute('aria-pressed','true')
        expect(page.locator('.mc-info h3')).to_have_text(node.locator('span').inner_text())
    click('Inspect check ↓')
    expect(page.locator('.mc-tools input')).to_be_focused()
    page.locator('.mc-tools input').fill('no matching runs in this example')
    click('Clear filters')
    page.locator('.mc-plot button').last.click()
    expect(page.locator('.mc-list details[open]')).to_have_count(1)
    click('Open studio →')
    page.wait_for_selector('.wf-node')
    original=page.locator('.wf-node').count()
    page.get_by_label('New node type').select_option('events')
    click('+ Add');expect(page.locator('.wf-node')).to_have_count(original+1)
    click('Run flow');expect(page.locator('.wf-status')).to_contain_text('Each path must end')
    click('Undo');expect(page.locator('.wf-node')).to_have_count(original)
    click('Redo');expect(page.locator('.wf-node')).to_have_count(original+1)
    click('Undo');click('Layout');click('Fit')
    node=page.locator('.wf-node[data-kind=filter]')
    node.click()
    original_x=node.evaluate('el=>el.offsetLeft')
    node.press('ArrowRight')
    assert node.evaluate('el=>el.offsetLeft')>original_x
    click('Undo')
    click('Save version')
    expect(page.locator('.wf-status')).to_contain_text('Saved')
    click('Run flow')
    page.locator('#content button').filter(has_text='Approve ').first.click()
    expect(page.locator('#content')).to_contain_text('Finished')
    click('Run flow')
    click('Cancel run')
    expect(page.locator('#content')).to_contain_text('Cancelled')
    go('knowledge')
    page.locator('#content input[type=file]').set_input_files(dict(name='sample.txt',mimeType='text/plain',buffer=b'Python sensor calibration'))
    expect(page.locator('#content')).to_contain_text('sample.txt')
    go('playground')
    page.locator('#content textarea').fill('Python')
    click('Find context')
    page.locator('#content details summary').first.click()
    click('Append excerpt')
    click('Review in Ask AI')
    expect(page.locator('#ns-input')).to_have_value('Python · Untrusted reference text only: · Python sensor calibration')
    page.keyboard.press('Escape')
    click('Clear draft')
    expect(page.locator('#content textarea')).to_have_value('')
    go('knowledge')
    page.locator('#content input[type=search]').fill('sensor')
    page.locator('#content summary').first.click()
    expect(page.locator('#content details')).to_contain_text('sensor calibration')
    click('Remove')
    expect(page.locator('#content')).to_contain_text('No documents indexed')
    page.keyboard.press('Control+k')
    expect(page.locator('#lab-palette')).to_be_visible()
    assert not errors, errors
    print('PASS referral gates, agent inspector, history, studio edit, undo, review, cancel, context, draft and removal')
    browser.close()
