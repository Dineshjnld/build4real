"""Local end-to-end checks for discovery, with and without the search server and WebGL."""
from playwright.sync_api import sync_playwright, expect
from layout_matrix_check import HOME, ready


def check_globe_opener(page, activate, fallback):
    """Direct entry opts into 3D once and keeps the usual list preference."""
    q=page.locator
    opener=q('#open-globe')
    canvas=q('#globe-stage canvas')
    activate(opener)
    expect(q('#hub-picker')).to_be_visible()
    if fallback:
        expect(q('#globe-note')).to_contain_text('3D preview unavailable',timeout=20000)
        expect(q('#city-globe')).to_be_hidden()
        expect(q('#hub-choices button').first).to_be_visible()
    else:
        page.wait_for_selector('#globe-stage:not([aria-busy]) canvas')
        expect(q('#show-globe')).to_have_attribute('aria-pressed','true')
        if page.viewport_size['width']<=760:
            expect(q('#hub-query')).not_to_be_focused()
        expect(q('#hub-choices button[tabindex="0"]')).to_have_count(1)
        q('#hub-query').press('ArrowDown')
        expect(q('#hub-choices button').first).to_be_focused()
        page.keyboard.press('Tab')
        expect(canvas).to_be_focused()
        canvas.press('=')
        expect(q('#globe-out')).to_be_enabled()
        activate(q('.globe-center'))
        expect(q('#globe-out')).to_be_disabled()
        canvas.press('=')
        canvas.press('Home')
        expect(q('#globe-out')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(q('#hub-picker')).to_be_hidden()
    expect(opener).to_be_focused()
    expect(canvas).to_have_count(0)
    expect(q('.globe-center')).to_have_count(0)


def exercise(browser, width, fallback=False):
    phone=width<600
    page=browser.new_page(viewport={'width':width,'height':844 if phone else 920},
                          has_touch=phone,is_mobile=phone,reduced_motion='reduce')
    page.set_default_timeout(20000)
    page.set_default_navigation_timeout(60000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 and r.url.startswith(HOME) else None)
    page.add_init_script("localStorage.setItem('b4r-streets','off')")
    if fallback:
        page.route('http://127.0.0.1:8749/**',lambda r:r.abort())
        page.add_init_script('''const context=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(kind,...args){
            return kind.includes('webgl')?null:context.call(this,kind,...args)
          }''')
    q=page.locator
    def wait():
        page.wait_for_function('!document.querySelector("#explore-grid[aria-busy]")')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    def search(text):
        field=q('#explore-query')
        field.fill(text);field.press('Enter');wait()
    def activate(locator):
        if phone:locator.tap()
        else:locator.click()
    page.goto(HOME,wait_until='domcontentloaded')
    ready(page,'home')
    if fallback:expect(q('#explore-source')).to_contain_text('Browser index')
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>/three.module|earth.webp|maplibre-gl.js/.test(r.name))")
    check_globe_opener(page,activate,fallback)
    activate(q('#all-hubs'))
    if phone:
        expect(q('#city-globe')).to_be_hidden()
        activate(q('#show-globe'))
    if fallback:
        expect(q('#globe-note')).to_contain_text('3D preview unavailable',timeout=20000)
        expect(q('#city-globe')).to_be_hidden()
    else:
        canvas=q('#globe-stage canvas')
        canvas.wait_for()
        page.wait_for_selector('#globe-stage:not([aria-busy]) canvas')
        assert q('#hub-picker').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
        original=q('#globe-go span').inner_text()
        activate(q('#globe-next'))
        assert q('#globe-go span').inner_text()!=original
        canvas.press('ArrowLeft')
        expect(q('#globe-go span')).to_have_text(original)
        if not phone:
            before=canvas.screenshot()
            box=canvas.bounding_box()
            x,y=box['x']+box['width']/2,box['y']+box['height']/2
            page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+70,y+15,steps=6);page.mouse.up()
            assert before!=canvas.screenshot(),'Globe did not rotate'
        activate(q('#globe-in'));expect(q('#globe-out')).to_be_enabled()
        activate(q('#globe-out'));expect(q('#globe-out')).to_be_disabled()
        activate(q('#show-globe'));expect(canvas).to_have_count(0)
        activate(q('#show-globe'));canvas.wait_for()
    q('#hub-query').fill('no such city')
    expect(q('#hub-choices')).to_contain_text('No city matches')
    q('#hub-query').fill('Bangalore')
    expect(q('#hub-choices button')).to_have_count(1)
    if fallback:q('#hub-query').press('Enter')
    else:activate(q('#globe-go'))
    wait()
    expect(q('#globe-stage canvas')).to_have_count(0)
    expect(q('#result-heading')).to_contain_text('Bengaluru')
    activate(q('#explore-tabs [data-kind=companies]'));wait()
    expect(q('#explore-grid article')).to_have_count(12)
    activate(q('#explore-more'));wait()
    expect(q('#explore-grid article')).to_have_count(24)
    q('#explore-sort').select_option('name');wait()
    assert q('#explore-grid .listing-title').evaluate_all('es=>es.every((e,i)=>!i||es[i-1].textContent.localeCompare(e.textContent)<=0)')
    activate(q('#explore-reset'));wait()
    search('companies hiring Python engineers in Hyderabad')
    counts=q('#explore-tabs span').all_text_contents()
    activate(q('#explore-tabs [data-kind=jobs]'));wait()
    assert counts==q('#explore-tabs span').all_text_contents()
    search('Python jobs in Hyderabad or Bengaluru')
    activate(q('#explore-filter'));activate(q('#explore-options .primary'));wait()
    for city in ['Hyderabad','Bengaluru']:expect(q('#explore-criteria')).to_contain_text(city)
    search('SQL jobs in Hyderabad and Bengaluru')
    jobs=q('#explore-grid .select-job')
    if jobs.count()>=2:
        for i in range(min(jobs.count(),3)):activate(jobs.nth(i))
        if jobs.count()>3:expect(jobs.nth(3)).to_be_disabled()
        activate(q('#compare-jobs'))
        expect(q('#role-comparison article')).to_have_count(min(jobs.count(),3))
        activate(q('#role-comparison .save-listing').first)
        page.keyboard.press('Escape');activate(q('#clear-tray'))
        expect(q('#explore-grid .save-listing').first).to_have_attribute('aria-pressed','true')
        activate(q('#show'));activate(q('#saved button').first)
        expect(q('#saved')).to_contain_text('Your plan is empty')
        page.keyboard.press('Escape')
    search('AI startups in Bangalore')
    activate(q('#explore-grid .listing-title').first)
    expect(q('#listing-drawer .listing-why')).to_contain_text('Bengaluru')
    activate(q('#listing-drawer').get_by_role('button',name='Company profile'))
    expect(q('#company-info')).to_be_visible(timeout=15000)
    page.keyboard.press('Escape')
    activate(q('#explore-grid .listing-title').first)
    activate(q('#listing-drawer').get_by_role('button',name='Map Bengaluru'))
    ready(page,'discover')
    expect(q('#scope-name')).to_have_text('Bengaluru')
    if fallback:
        activate(q('#map-message button'))
        expect(q('#company-grid article').first).to_be_visible()
    activate(q('#lab-search'))
    q('#lab-palette input').fill('AI startups in Chennai')
    q('#lab-palette input').press('Enter')
    ready(page,'home');wait()
    expect(q('#explore-criteria')).to_contain_text('Chennai')
    assert not errors,errors
    print('PASS',width,'fallback' if fallback else '3D','city picker, results, filters, search, company and map handoff',flush=True)
    page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
        exercise(browser,1366)
        exercise(browser,390)
        exercise(browser,320,True)
        browser.close()
