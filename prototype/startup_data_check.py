"""Offline consistency checks for the local startup and hiring snapshots."""
from pathlib import Path
import json
import collections
import re

from import_startups import link,area_point
from sync_jobs import destinations,boards

assets=Path(__file__).with_name('assets')
def read(name):
    return json.loads((assets/(name+'.json')).read_text(encoding='utf8'))

catalog=read('startup-index')
cities={**read('hubs'),**catalog['points']}
rows=catalog['rows']
sources=catalog['sources']
assert sources==read('directory-sources')
assert all(link(url) for label,url in sources.values())
seen=set()
usage=collections.Counter()
for record in rows:
    name,city=record['name'],record['city']
    key=(re.sub('[^a-z0-9]','',name.casefold()),city)
    assert key not in seen and city in cities
    seen.add(key)
    lon,lat=cities[city]
    assert 68<lon<98 and 6<lat<38
    assert record['sources']
    if 'point' in record:
        x,y=record['point']
        assert record['pointSource'] in record['sources']
        assert abs(x-lon)<0.5 and abs(y-lat)<0.41
        assert x==round(x,3) and y==round(y,3)
    for n in record['sources']:
        assert str(n) in sources
        usage[n]+=1
    for field in ['career','profile','site']:
        if field in record:assert link(record[field])==record[field]
    for title,url in record.get('leads',[]):
        assert title and link(url)==url
    assert not {'jobs','email','founders','phone','contact','address'} & set(record)
assert sum('point' in r for r in rows if r['city']=='Hyderabad')>=750
for x,y in [(None,17.4),(78.4867,17.385),(78.49,17.39),(77.59,12.97),(78.3,float('nan')),('78.3',17.2)]:
    assert not area_point(dict(lng=x,lat=y),cities['Hyderabad'])
for value in ['http://example.org/','https://a@b.org','javascript:alert(1)','https://127.0.0.1','https://bad.invalid','//example.org']:
    assert not link(value)
jobs=read('jobs')['jobs']
for job in jobs:
    employer,number=job['id'].rsplit('-',1)
    assert number.isdigit() and boards[employer]==job['company']
    assert destinations(employer,number)==(job['board'],job['url'])
    assert job['city'] in cities
print('PASS',len(rows),'company locations,',len(set(r['city'] for r in rows)),'cities,',len(usage),'contributing URLs,',len(jobs),'board jobs')
