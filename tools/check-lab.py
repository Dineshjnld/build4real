"""Local browser integration, guest data only. Start the Rust server first."""
from playwright.sync_api import sync_playwright, expect
import sys
base='http://127.0.0.1:'+(sys.argv[1] if len(sys.argv)>1 else '8756')+'/#'
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(5500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def go(route):
        page.goto(base+route)
        page.wait_for_selector('body[data-screen="'+route+'"]')
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    go('referrals')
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
    go('studio')
    click('Save version')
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
    page.keyboard.press('Control+k')
    expect(page.locator('#lab-palette')).to_be_visible()
    assert not errors, errors
    print('PASS referral gates, activity, workflow review and cancel, context, draft and search')
    browser.close()
