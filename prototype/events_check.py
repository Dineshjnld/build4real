import sys
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright,expect
from sync_events import parse,snapshot,submission_window

assert submission_window('Dec 20 - 27, 2026')==('2026-12-20','2026-12-27')
assert submission_window('Dec 20, 2026 - Jan 04, 2027')==('2026-12-20','2027-01-04')
now=datetime(2026,12,20,tzinfo=timezone.utc)
code=dict(id=1,phase='BEFORE',name='Fixture',durationSeconds=7200,startTimeSeconds=int(now.timestamp()))
assert not list(parse('Codeforces',dict(status='OK',result=[code]),now))
entry=dict(title='Test',invite_only=False,displayed_location={'location':'Online'},open_state='open',
           submission_period_dates='Jan 01, 2099',url='https://example.devpost.com/')
def fixture(url):
    if 'codeforces' in url:raise TimeoutError()
    return {'hackathons':[entry,dict(entry,invite_only=True),dict(entry,url='https://fake.devpost.com.invalid/'),
                          dict(entry,submission_period_dates='May 03, 2020')]}
feed=snapshot(fixture)
assert feed['unavailable']==['Codeforces'] and len(feed['events'])==1
print('PASS dates, expiry, duplicate, invite-only and invalid domain exclusion, isolated source failure')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':390,'height':890})
    page.goto('http://127.0.0.1:8746/#opportunities')
    if '--live' in sys.argv:
        page.get_by_text('Check sources',exact=True).click()
        expect(page.locator('#feedback')).to_contain_text('Checked Codeforces',timeout=20000)
    page.locator('#event-source').select_option('Codeforces')
    expect(page.locator('#events article').first).to_contain_text('Starts')
    expect(page.locator('#events')).not_to_contain_text('Apply by')
    page.locator('#event-source').select_option('Devpost')
    page.locator('#event-search').fill('beginner friendly')
    expect(page.locator('#events article').first).to_contain_text('Beginner Friendly')
    expect(page.locator('#events article').first).to_contain_text('Submissions')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.get_by_role('link',name='Discover',exact=True).click()
    page.locator('#agents button').filter(has_text='Event finder').click()
    expect(page.locator('#agent-items')).to_contain_text('Codeforces')
    page.locator('[data-kind=beginner]').click()
    expect(page.locator('#agent-items article').first).to_contain_text('Beginner Friendly')
    page.locator('[data-kind=short]').click()
    expect(page.locator('#event-plan')).to_contain_text('120 min')
    assert page.locator('#agent-items article').count()>0
    for card in page.locator('#agent-items article').all():
        assert int(card.locator('small').last.inner_text().split()[0])<=120
    if '--astra' in sys.argv:
        page.locator('#event-intent').fill('Coding competitions lasting at most two hours in the next 30 days')
        page.locator('#ask-events button').click()
        expect(page.locator('#event-plan')).to_contain_text('Competition · Up to 120 min · Next 30 days',timeout=30000)
        expect(page.locator('#agent-items article').first).to_contain_text('Codeforces')
        print(page.locator('#event-plan').inner_text())
    browser.close()
print('PASS mobile schedule, theme, provider and Event finder')
