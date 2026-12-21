"""Exercise board data boundaries plus optional real, read-only refresh."""
import sys
from sync_jobs import snapshot,arrangement,experience
for text,expected in [
    ('3–6 years of experience with React',[3,6]),
    ('0 to 2 years of relevant experience',[0,2]),
    ('At least 1 year of hands-on experience',[1,None]),
    ('5+ years of professional experience',[5,None]),
    ('Backed by 30 years of experience',None),
    ('5+ years of experience preferred',None),
    ('5+ years of experience including 2 years in management',None),
    ('4–7+ years of experience',None),
    ('2.5+ years of experience',None),
    ('6-2 years of experience',None)]:
    assert experience(text)==expected,text
for example,expected in [
    ('This role is hybrid with weekly visits.', 'Hybrid'),
    ('This is a remote position based in Hyderabad.', 'Remote'),
    ('All of our roles are remote, with location restrictions.', 'Remote'),
    ('This role will be on-site in our office.', 'On-site'),
    ('This role is in-office at our main location.', 'On-site'),
    ('#LI-ONSITE', 'On-site'),
    ('Hybrid cloud. On-site day care. Remote sales team.', None),
    ('This role is remote or hybrid.', None),
    ('This role is not remote.', None),
    ('This role is hybrid. #LI-REMOTE', None)]:
    assert arrangement(example)==expected,example
from playwright.sync_api import sync_playwright,expect

def fixture(board):
    if board=='gitlab':raise TimeoutError()
    if board!='doordashindia':return []
    job=dict(absolute_url='https://job-boards.greenhouse.io/doordashindia/jobs/42',title='Example role',
             id=42,location={'name':'Hyderabad, India'},content='&lt;p&gt;Python and React. This role is hybrid.&lt;/p&gt;<script>#LI-REMOTE</script>')
    return [job,job,dict(job,location={'name':'Remote, India'}),
            dict(job,absolute_url='https://example.org/jobs/42'),
            dict(job,application_deadline='2020-01-01T00:00:00Z')]

result=snapshot(fixture)
assert len(result['jobs'])==1 and result['jobs'][0]['skills']==['Python','React']
assert result['jobs'][0]['mode']=='Hybrid'
assert [b['board'] for b in result['boards'] if not b['available']]==['gitlab']
print('PASS outage isolation, exact URL host, expiry, skill extraction, remote exclusion and deduplication')
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    p=browser.new_page(viewport={'width':375,'height':850})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8746/#startups')
    if '--live' in sys.argv:
        p.get_by_text('Check job boards',exact=True).click()
        expect(p.locator('#feedback')).to_contain_text('city-specific postings',timeout=38000)
        print(p.locator('#feedback').inner_text())
    p.locator('#country').select_option('IN')
    p.get_by_label('Filter startups by city').select_option(label='Hyderabad')
    p.locator('#hiring-search').fill('DoorDash')
    expect(p.locator('.cards article')).to_have_count(1)
    expect(p.locator('.job-links a').first).to_be_visible()
    assert p.locator('.job-links a').first.get_attribute('href').startswith('https://job-boards.greenhouse.io/doordashindia/jobs/')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    browser.close()
print('PASS mobile job search and source URL')
