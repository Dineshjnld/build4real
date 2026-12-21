from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timezone
import sys,requests
home='http://127.0.0.1:8746'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':375,'height':920},reduced_motion='reduce')
 stamp=datetime.now(timezone.utc).isoformat()
 board='https://job-boards.greenhouse.io/example'
 jobs=[dict(city='Pune',company='Example',id=str(i),role=role,years=years,checked=stamp,skills=['Rust'],board=board,url=board+'/jobs/'+str(i)) for i,(role,years) in enumerate([('Minimum',[5,None]),('Range',[3,5]),('Unknown',None)])]
 p.route('**/assets/jobs.json',lambda route:route.fulfill(json=dict(checked=stamp,boards=[],jobs=jobs)))
 p.goto(home)
 expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=25000)
 p.locator('#brief-open').click()
 group=p.locator('#brief-results section').first
 for years,labels in [(2,[]),(3,['Range']),(5,['Minimum','Range']),(8,['Minimum'])]:
  p.locator('#brief-query').fill(f'Rust jobs in Pune with {years} years of experience')
  p.locator('#brief-local').click()
  expect(p.locator('#brief-status')).to_contain_text('Local filters applied')
  expect(group.locator('article')).to_have_count(len(labels))
  for label in labels:expect(group).to_contain_text(label)
  if years>=5:expect(group).to_contain_text('5+ years of experience')
 b.close()
print('PASS mobile experience ranges, unknowns and open-ended minimums')
if '--live' in sys.argv:
 r=requests.post('http://127.0.0.1:8748/scout',headers={'Origin':home,'Content-Type':'text/plain'},data='Jobs in Pune for someone with 7 years of experience',timeout=35)
 r.raise_for_status()
 plan=r.json()
 assert plan['years']==7 and plan['locations']==['Pune']
 rows=requests.get(home+'/assets/jobs.json').json()['jobs']
 expected={row['id'] for row in rows if row['city']=='Pune' and row['years'] and row['years'][0]<=7<=(row['years'][1] or 80)}
 assert expected and expected==set(plan['matches'])
 print('PASS live Astra career scout matches source experience bounds')
