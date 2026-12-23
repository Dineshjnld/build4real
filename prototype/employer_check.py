"""Local catalog, browser and optional live career agent tests."""
from sync_employers import check,sources
from map_ui import open_map
from playwright.sync_api import sync_playwright,expect
import sys
fixture='Knight21 Careers Kakinada App Developer On-site Kakinada 0-1 year Flutter React Native Java Kotlin Swift'
assert len(check(sources[1],lambda u:fixture)['jobs'])==1
for invalid in ['<script>'+fixture+'</script>Knight21 Careers Kakinada',fixture.replace('On-site','Closed On-site'),fixture.replace('Kotlin','')]:
    assert not check(sources[1],lambda u:invalid)['jobs']
try:check(sources[1],lambda u:fixture.replace('Kakinada','Delhi'))
except ValueError:pass
else:raise AssertionError('Wrong city accepted')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport={'width':390,'height':900},reduced_motion='reduce')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8746/#startups')
    select=p.get_by_label('Filter startups by city')
    select.select_option(label='Nellore')
    # Keep career-page checks distinct from the additional startup leads.
    careers=p.locator('#content .directory-link').filter(has_text=' careers ↗')
    expect(careers).to_contain_text('Tech Minds')
    expect(p.locator('.job-links a')).to_have_count(4)
    select.select_option(value='')
    for area,company in [('Thimmapuram','Krify'),('Kazipet','Nevatrix')]:
        p.locator('#hiring-search').fill(area)
        expect(p.locator('#content .directory-link')).to_have_count(1)
        expect(p.locator('#content .directory-link')).to_contain_text(company)
        p.locator('#content').get_by_role('button',name='Details for '+company).click()
        expect(p.locator('#company-info')).to_contain_text(area)
        p.keyboard.press('Escape')
    p.locator('#hiring-search').fill('')
    for city,count in [('Guntur',1),('Warangal',2),('Tirupati',2),('Kakinada',3)]:
        select.select_option(label=city)
        expect(careers).to_have_count(count)
        expect(p.locator('#content')).to_contain_text('No roles indexed')
    p.locator('#hiring-search').fill('Kotlin')
    expect(p.locator('.job-links a')).to_have_attribute('href','https://knight21.in/careers')
    expect(p.locator('.job-links')).to_contain_text('On-site')
    p.locator('#content').get_by_role('button',name='Details for Knight21 Digi Hub in Kakinada').click()
    expect(p.locator('#company-info')).to_contain_text('Career page checked')
    expect(p.locator('#company-info')).to_contain_text('knight21.in')
    expect(p.locator('#company-info article')).to_have_count(1)
    p.keyboard.press('Escape')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    open_map(p)
    p.locator('#suggested button').filter(has_text='Kakinada').click()
    expect(p.locator('#map-state')).to_contain_text('Kakinada',timeout=20000)
    expect(p.locator('#companies a').filter(has_text=' careers ↗')).to_have_count(3)
    p.get_by_role('button',name='Details for Knight21 Digi Hub in Kakinada').click()
    expect(p.locator('#company-info')).to_contain_text('App Developer')
    assert p.locator('#company-profile').evaluate('d=>d.scrollWidth<=d.clientWidth')
    p.keyboard.press('Escape')
    p.locator('#agents button').first.click()
    expect(p.locator('#agent-items')).to_contain_text('App Developer')
    if '--live' in sys.argv:
        p.locator('#project-intent').fill('Entry level Flutter in Kakinada')
        p.locator('#ask-projects button').first.click()
        expect(p.locator('#project-plan')).to_contain_text('Flutter',timeout=30000)
        expect(p.locator('#agent-items article')).to_have_count(1)
        expect(p.locator('#agent-items article a')).to_have_attribute('href','https://knight21.in/careers')
        print('PASS live Astra employer match')
    assert not errors,errors
    b.close()
print('PASS source guards, directory, skill filtering, city map and career agent')

