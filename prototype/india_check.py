from playwright.sync_api import sync_playwright,expect
from india import lookup
import sys
areas=lookup({})['regions']
assert len(areas)==36
for code,name,total,date in areas:
    found=lookup({'region':code})['places']
    assert total>0 and found and all(row['region']==name for row in found)
assert lookup({'lat':16.50745,'lon':80.6466})['places'][0]['name']=='Vijayawada'
assert lookup({'term':'Vizag'})['places'][0]['name']=='Visakhapatnam'
print('PASS all 36 regions, nearest point and alias lookup')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport={'width':375,'height':850})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8746/#discover')
    p.locator('#scout-location').click()
    p.locator('#india-toggle').click()
    expect(p.locator('#region option')).to_have_count(37)
    q=p.locator('#locality')
    q.fill('Vijayawada')
    q.press('Enter')
    expect(p.locator('#places')).to_contain_text('Madhya Pradesh')
    p.locator('#places button').filter(has_text='Andhra Pradesh').first.click()
    expect(p.locator('#nearby')).to_contain_text('SandSpace')
    expect(p.locator('#map-state')).to_contain_text('Vijayawada · 50 km',timeout=18000)
    for index in range(3):
        if not p.locator('#agents').is_visible():p.locator('#scout-matches').click()
        p.locator('#agents button').nth(index).click()
        expect(p.locator('#agent-note')).to_contain_text('Vijayawada · Within 50 km')
        expect(p.locator('#agent-items')).not_to_contain_text('Hyderabad')
        expect(p.locator('#agent-items')).not_to_contain_text('Online')
        if index==0:
            expect(p.locator('#agent-items')).to_contain_text('SandSpace')
            if '--live' in sys.argv:
                p.locator('#project-intent').fill('Find entry-level Python jobs')
                p.locator('#ask-projects button').first.click()
                expect(p.locator('#project-plan')).to_contain_text('Python',timeout=30000)
                expect(p.locator('#agent-items')).to_contain_text('Software Trainee')
                expect(p.locator('#agent-items')).not_to_contain_text('Hyderabad')
                expect(p.locator('#area-scan')).to_have_attribute('aria-pressed','true')
                print('PASS live Career Scout inside selected radius')
        p.keyboard.press('Escape')
    if not p.locator('#radius').is_visible():p.locator('#scout-location').click()
    p.locator('#radius').fill('150')
    p.locator('#radius').press('Tab')
    expect(p.locator('#map-state')).to_contain_text('150 km')
    expect(p.locator('#nearby')).to_contain_text('150 km')
    if not p.locator('#agents').is_visible():p.locator('#scout-matches').click()
    p.locator('#agents button').first.click()
    expect(p.locator('#agent-note')).to_contain_text('Within 150 km')
    p.keyboard.press('Escape')
    p.locator('#area-scan').click()
    expect(p.locator('#nearby')).to_be_empty()
    expect(p.locator('#area-scan')).to_have_attribute('aria-pressed','false')
    if '--live' in sys.argv:
        q.fill('Find companies within 40 km of Guntur in Andhra Pradesh')
        p.locator('#india-ai').click()
        expect(p.locator('#india-status')).to_contain_text('Astra searched',timeout=30000)
        expect(p.locator('#radius')).to_have_value('40')
        p.locator('#places button').filter(has_text='Andhra Pradesh').first.click()
        expect(p.locator('#nearby')).to_contain_text('SandSpace')
        print('PASS live Astra Guntur 40 km search')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    b.close()
print('PASS mobile disambiguation and nearby listings')
