"""Local map ranking, hover, keyboard and sample separation checks."""
import re
from map_ui import open_map
from playwright.sync_api import sync_playwright, expect
from layout_matrix_check import OUT

def check(browser):
    p=browser.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce')
    p.set_default_timeout(22000)
    errors,calls=[],[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:calls.append(r.url))
    open_map(p)
    q=p.locator
    rows=q('#suggested .city-result')
    sort=q('#city-order')
    expect(q('#finder-count')).to_contain_text('7 samples')
    expect(sort).to_have_value('roles')
    hyderabad=rows.filter(has_text='Hyderabad')
    expect(hyderabad).to_be_visible()
    assert rows.count()>2
    def values():
        return rows.locator('meter').evaluate_all('(items)=>items.map(m=>m.value)')
    def names():
        return rows.locator('.city-name').all_inner_texts()
    assert values()==sorted(values(),reverse=True)
    # The zoom level and available feeds determine whether this city shares
    # a marker. In either case its exact marker must highlight without moving.
    cluster=q('#atlas :is(.hub-cluster,.hub-dot)[title*="Hyderabad"]').first
    expect(cluster).to_be_visible()
    before=cluster.bounding_box()
    hyderabad.hover()
    expect(cluster).to_have_class(re.compile(r'\bhub-preview\b'))
    assert before==cluster.bounding_box()
    p.screenshot(path=OUT/'city-scout-linked.png')
    p.mouse.move(2,2)
    expect(q('.hub-preview')).to_have_count(0)
    hyderabad.focus()
    expect(q('.hub-preview')).to_have_count(1)
    sort.focus()
    expect(q('.hub-preview')).to_have_count(0)
    sort.select_option('name')
    assert names()==sorted(names(),key=str.casefold)
    sort.select_option('listings')
    assert values()==sorted(values(),reverse=True)
    q('#hiring-now').click()
    expect(q('#finder-count')).not_to_contain_text('sample')
    q('#hiring-now').click()
    expect(q('#finder-count')).to_contain_text('7 samples')
    sort.select_option('roles')
    hyderabad.focus()
    p.keyboard.press('Enter')
    expect(q('#map-state')).to_contain_text('Hyderabad')
    # Newly indexed jobs precede samples. Follow the visible pagination
    # until the first sample, checking that each page actually adds jobs.
    cards=q('#roles article')
    expect(cards.first).to_be_visible()
    more=q('#roles').get_by_role('button',name='Show more roles')
    samples=cards.filter(has_text='Sample role')
    while not samples.count() and more.is_visible():
        shown=cards.count()
        more.click()
        assert cards.count()>shown
    expect(samples.first.locator('.job-source')).to_have_text('Sample · Unverified')
    expect(q('#roles')).to_contain_text('Sample role')
    expect(q('#roles')).not_to_contain_text('Checked Date unavailable')
    q('#scope-clear').click()
    for width in (320,360,375,390,430,600,760,768,991,1024,1366):
        p.set_viewport_size(dict(width=width,height=844))
        if width in (320,390,1366):
            p.evaluate('scrollTo(0,0)')
            p.wait_for_function("""()=>Math.abs(document.querySelector('#atlas canvas').clientWidth-document.querySelector('#atlas').clientWidth)<2""")
            p.screenshot(path=OUT/f'city-toolbar-{width}.png')
        for kind in ('Hackathon',''):
            q('#browse-kind').select_option(kind)
            assert p.evaluate("""() => {
                const panel=document.querySelector('#browse-tools')
                const city=document.querySelector('#scout-panel')
                const rects=[...panel.querySelectorAll('input,button,select')].map(e=>e.getBoundingClientRect()).filter(r=>r.width)
                const overlaps=rects.some((a,i)=>rects.slice(i+1).some(b=>
                    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1&&
                    Math.min(a.right,b.right)-Math.max(a.left,b.left)>1))
                return !overlaps && document.documentElement.scrollWidth<=innerWidth+1 &&
                    panel.scrollWidth<=panel.clientWidth+1 && city.scrollWidth<=city.clientWidth+1
            }"""),(width,kind)
    assert not errors and not any('/api/ai/' in url or '/evidence' in url for url in calls),errors
    p.close()
    print('PASS city ranking, sample separation, marker preview, camera stability, keyboard, 22 toolbar cases')

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        try:
            check(browser)
        finally:
            browser.close()
