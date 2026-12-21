from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timezone
stamp=datetime.now(timezone.utc).isoformat()
def contest(i,time,duration):
 return dict(name='Contest '+str(i)+'; '+('అ'*30)+'\r\nATTENDEE:fake',category='Competition',organizer='Codeforces',city='Online',source='Codeforces',url=f'https://codeforces.com/contest/{i}',starts='2099-01-01T'+time+':00Z',duration=duration,kind='start')
events=[contest(1,'13:00',180),contest(2,'13:30',60),contest(3,'14:30',60),contest(4,'16:00',60)]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 for zone,width in [('Asia/Kolkata',375),('America/New_York',1440)]:
  p=b.new_page(viewport=dict(width=width,height=920),timezone_id=zone,reduced_motion='reduce')
  p.route('**/assets/events.json',lambda route:route.fulfill(json=dict(checked=stamp,events=events,unavailable=[])))
  p.goto('http://127.0.0.1:8746/')
  expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=25000)
  p.locator('#agents button').nth(1).click()
  p.locator('#contest-plan summary').click()
  expect(p.locator('#contest-zone')).to_contain_text(zone)
  p.locator('#contest-from').fill('18:00' if width==375 else '08:00')
  expect(p.locator('#contest-summary')).to_contain_text('2 scheduled')
  p.locator('#contest-break').select_option('0')
  expect(p.locator('#contest-summary')).to_contain_text('3 scheduled')
  expect(p.locator('#contest-list')).not_to_contain_text('Contest 1')
  assert p.locator('#agent-results').evaluate('d=>d.scrollWidth<=d.clientWidth')
  with p.expect_download() as download:p.locator('#contest-export').click()
  raw=download.value.path().read_bytes()
  assert max(map(len,raw.split(b'\r\n')))<=75
  assert raw.count(b'BEGIN:VEVENT')==3 and b'DTSTART:20990101T133000Z' in raw and b'\r\nATTENDEE:' not in raw
  p.locator('#contest-from').fill('23:00')
  p.locator('#contest-to').fill('04:00')
  expect(p.locator('#contest-export')).to_be_disabled()
  p.close()
 b.close()
print('PASS schedule optimization, gaps, time zones, overnight availability and safe calendar export')
