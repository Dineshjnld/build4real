"""Optional live test with a synthetic query only."""
from playwright.sync_api import sync_playwright,expect
import sys
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport={'width':375,'height':820})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8746/#discover')
    p.locator('#scout-location').click()
    q=p.locator('#city-query')
    q.fill('online hackathons')
    q.press('Enter')
    expect(p.locator('#city-reply')).to_contain_text('Online · Hackathon')
    expect(p.locator('#upcoming article').first).to_be_visible()
    for card in p.locator('#upcoming article').all():
        expect(card.locator('small').first).to_have_text('Hackathon · Online')
    if '--live' in sys.argv:
        p.locator('#planner').select_option('openai')
        q.fill('Compare Python projects in Tokyo and London for an hour and a quarter')
        q.press('Enter')
        expect(p.locator('#comparison button')).to_have_count(2,timeout=23000)
        expect(p.locator('.pair-pin')).to_have_count(2)
        expect(p.locator('#skill')).to_have_value('Python')
        expect(p.locator('#time')).to_have_value('75')
        for city in ['London','Tokyo']:
            p.locator('#comparison button').filter(has_text=city).click()
            expect(p.locator('#city-reply')).to_contain_text(city)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('PASS live two-city comparison, Python, 75 minutes')
    assert not errors,errors
    b.close()
print('PASS local online hackathon search')
