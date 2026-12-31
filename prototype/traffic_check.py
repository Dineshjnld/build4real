"""Synthetic browser-only role. The test never edits the employer feed."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport=dict(width=1280,height=800))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    source=(Path(__file__).parent/'assets/city-scout.js').read_text(encoding='utf8')
    fixture="""const catalog=[{company:'Microsoft',city:'Hyderabad',role:'Synthetic test engineer',id:'test-only',skills:['Python'],years:[3,5],url:'https://example.invalid/'}]"""
    assert 'const catalog=roles()' in source
    p.route('**/assets/city-scout.js*',lambda r:r.fulfill(body=source.replace('const catalog=roles()',fixture),content_type='text/javascript'))
    p.route('**/smollm2.gguf',lambda r:r.abort())
    p.goto('http://127.0.0.1:8746/#world',wait_until='domcontentloaded')
    actors=p.locator('.city-actors.models-ready')
    expect(actors).to_be_visible(timeout=90000)
    before=actors.get_attribute('data-traffic')
    assert before
    expect(actors).not_to_have_attribute('data-traffic',before,timeout=12000)
    pause=p.locator('#tour-pause')
    pause.click()
    frozen=actors.get_attribute('data-traffic')
    p.wait_for_timeout(650)
    assert actors.get_attribute('data-traffic')==frozen
    pause.click()
    panel=p.locator('#browser-advisor')
    panel.locator('summary').click()
    panel.locator('[name=skill]').fill('Python')
    panel.locator('form>button').click()
    expect(panel).to_contain_text('No mapped Hyderabad office matches')
    panel.locator('[name=years]').fill('3')
    panel.locator('form>button').click()
    expect(panel).to_contain_text('First stop: Microsoft')
    expect(actors).to_have_attribute('data-destination','Microsoft',timeout=90000)
    expect(p.locator('.city-destination')).to_contain_text('Street arrival',timeout=60000)
    panel.get_by_text('Stop office visits',exact=True).click()
    expect(p.locator('.city-destination')).to_be_hidden()
    expect(panel).to_contain_text('Local office visits stopped')
    assert not errors,errors
    print('PASS moving/paused traffic, reject at 2 years, autonomous Microsoft arrival at 3 years')
    b.close()
