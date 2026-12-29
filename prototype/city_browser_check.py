"""Live street tiles, local worker communication, motion and fallback."""
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:8746/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome',args=['--enable-webgl'])
    page = browser.new_page(viewport={'width': 1366, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url, wait_until='domcontentloaded')
    bot = page.locator('.city-bot').first
    expect(bot).to_be_visible(timeout=60000)
    expect(page.locator('.city-actors.models-ready')).to_be_visible(timeout=30000)
    expect(page.locator('.city-actors canvas')).to_have_count(0)
    expect(page.locator('#atlas canvas.maplibregl-canvas')).to_have_count(1)
    assert page.locator('#atlas').evaluate('el=>el.clientWidth>=innerWidth-2 && el.clientHeight>=innerHeight-2'),page.locator('#atlas').bounding_box()
    def position():
        return bot.evaluate('b=>b.style.transform')
    initial = position()
    page.wait_for_timeout(1200)
    assert initial != position()
    page.click('#tour-pause')
    still = position()
    page.wait_for_timeout(600)
    assert still == position()
    anchor = bot.get_attribute('data-anchor')
    canvas = page.locator('#atlas canvas.maplibregl-canvas')
    for key in ['ArrowRight', 'Shift+ArrowRight', '+']:
        before = position()
        canvas.press(key)
        page.wait_for_function('(old)=>document.querySelector(".city-bot").style.transform!==old',arg=before)
        page.wait_for_timeout(600)
        assert anchor == bot.get_attribute('data-anchor'), key
    expect(page.locator('.city-actors.models-ready')).to_be_visible()
    page.click('#tour-pause')
    page.click('#tour-run')
    expect(page.locator('#city-tour output')).to_contain_text('Snapshot', timeout=15000)
    expect(page.locator('#map-history li').first).to_contain_text('Hyderabad')
    expect(page.locator('.city-bot.meeting')).to_have_count(3,timeout=25000)
    for actor in page.locator('.city-bot').all():
        expect(actor).to_be_in_viewport(ratio=.9)
    page.screenshot(path='research/city-meeting.png')
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('.city-actors')).to_have_attribute('data-still','')
    page.select_option('#city-tour select',label='Bengaluru')
    expect(bot).to_be_visible(timeout=60000)
    page.click('#tour-run')
    expect(page.locator('#city-tour output')).to_contain_text('Bengaluru ·',timeout=15000)
    page.click('#city-tour a')
    expect(bot).to_be_hidden()
    assert not errors, errors
    browser.close()
    fallback = pw.chromium.launch(args=['--disable-webgl'])
    page = fallback.new_page()
    page.goto(url,wait_until='domcontentloaded')
    expect(page.locator('#finder')).to_be_visible()
    expect(page.locator('#atlas')).to_be_hidden(timeout=30000)
    fallback.close()
    print('PASS walking, pause, meeting, history, reduced motion, city switch, overview, fallback')
