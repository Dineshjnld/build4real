"""Extract factual directory leads from locally reviewed public map pages.
No network calls. Run with snapshot directory, numbered links and India GeoNames DB.
Public URLs are never passed to a crawler or treated as hiring evidence.
"""
import argparse,collections,json,math,re,sqlite3
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlsplit,urlunsplit
from html.parser import HTMLParser

assets=Path(__file__).resolve().parent/'assets'
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts=[]
    def handle_data(self,data):
        if self.lasttag=='script' and data.startswith('self.__next_f.push('):
            try:
                part,_=json.JSONDecoder().raw_decode(data,19)
                if part[0]==1 and isinstance(part[1],str):self.scripts.append(part[1])
            except (ValueError,IndexError,TypeError):pass

def extract(path):
    page=Page()
    page.feed(path.read_text(encoding='utf8'))
    body=''.join(page.scripts)
    decoder=json.JSONDecoder()
    for m in re.finditer(r'\{"(?:slug|id|name|kind|logo|title)":',body):
        try:r,_=decoder.raw_decode(body,m.start())
        except ValueError:continue
        if r.get('name') and ('lat' in r or 'sourceKind' in r) and ('sector' in r or 'category' in r or 'sectors' in r):yield r

def clean(text,n=100):
    if not isinstance(text,(int,str)) or str(text).startswith('$'):return ''
    return ' '.join(str(text).split())[:n]

def link(value):
    if not isinstance(value,str) or len(value)>512 or re.search(r'[\s\\]',value):return ''
    try:u=urlsplit(value)
    except ValueError:return ''
    if u.scheme!='https' or not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}',u.netloc,re.I):return ''
    if u.hostname.endswith(('.local','.internal','.invalid','.example')):return ''
    return urlunsplit(('https',u.netloc.lower(),u.path,u.query if not u.query.startswith('utm_') else '',''))

def area_point(row,center):
    """Keep approximate public business areas only. Reject placeholder city pins."""
    lon,lat=row.get('lng'),row.get('lat')
    if not all(type(v) in (int,float) and math.isfinite(v) for v in (lon,lat)):return
    x,y=center
    if abs(lon-x)>1 or abs(lat-y)>1:return
    km=111.2*math.hypot((lon-x)*math.cos(math.radians(y)),lat-y)
    if not 0.1<km<=45:return
    if (round(lon,4),round(lat,4)) in {(78.4867,17.385),(77.5946,12.9716),(80.2707,13.0827),(73.8567,18.5204)}:return
    return [round(lon,3),round(lat,3)]

def collect(folder,sources,db):
    output={}
    points={}
    totals=collections.Counter()
    hubs=json.loads((assets/'hubs.json').read_text(encoding='utf8'))
    cities={14:None,2:'Hyderabad',9:'Bengaluru',37:'Chennai',44:'Pune',51:None,26:None,1:'Hyderabad',11:'Bengaluru'}
    for k,local in cities.items():
        path=folder/f'{k}.html'
        stamp=datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).date().isoformat()
        for r in extract(path):
            if r.get('kind',r.get('type','startup'))!='startup' or r.get('active') is False or r.get('isApproved') is False:continue
            if r.get('status')=='unpublished':continue
            city=local or r.get('city')
            if not city or city=='Other':continue
            if city not in hubs and city not in points:
                loc=db.execute("SELECT lon,lat FROM places JOIN aliases USING(id) WHERE term=? AND (?!=14 OR region='02') ORDER BY pop DESC LIMIT 1",(city.lower(),k)).fetchone()
                if not loc:continue
                points[city]=loc
            name=clean(r['name'])
            key=(city,re.sub('[^a-z0-9]','',name.casefold()))
            if not key[1]:continue
            site=link(r.get('website'))
            careers=link(r.get('jobsUrl') or r.get('careersUrl'))
            if careers.rstrip('/')==site.rstrip('/'):careers=''
            if k==2 and r.get('needsReview'):continue
            sector=clean(r.get('sector') or r.get('sectors') or r.get('category'))
            item=output.setdefault(key,dict(name=name,city=city,sector=sector,sources=[],observed=stamp))
            if k not in item['sources']:item['sources'].append(k)
            if local and 'point' not in item and not r.get('needsReview'):
                point=area_point(r,hubs.get(city) or points[city])
                if point:item.update(point=point,pointSource=k)
            for field,value in dict(site=site,career=careers,stage=clean(r.get('stage') or r.get('fundingStage')),area=clean(r.get('area')),founded=clean(r.get('founded') or r.get('foundedYear')),size=clean(r.get('employeeCount')),tags=[clean(t,40) for t in (r.get('tags') or [])[:6] if clean(t,40)]).items():
                if value:item.setdefault(field,value)
            if isinstance(r.get('hiring'),dict):
                jobs={}
                for j in r['hiring'].get('roles',[]):
                    url=link(j.get('url'))
                    title=clean(j.get('title'),140)
                    if title and url:jobs[url]=title
                if jobs:item['leads']=[[title,url] for url,title in jobs.items()]
            totals[k]+=1
        if not totals[k]:raise ValueError(f'No usable rows for source {k}')
    # City directory pages publish a bounded first page as schema.org data.
    # A district, state or national rank does not establish a city.
    for n,(label,url) in sources.items():
        if not (url.startswith('https://indianstartupmap.com/cities/') or n=='61') or n=='23':continue
        path=folder/f'{n}.html'
        if not path.is_file():continue
        stamp=datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).date().isoformat()
        city='Jaipur' if n=='61' else url.rstrip('/').split('/')[-1].title()
        if city not in points and city not in hubs:
            loc=db.execute("SELECT lon,lat FROM places JOIN aliases USING(id) WHERE term=? ORDER BY pop DESC LIMIT 1",(city.lower(),)).fetchone()
            if not loc:continue
            points[city]=loc
        for script in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',path.read_text(encoding='utf8'),re.S):
            try:data=json.loads(script)
            except ValueError:continue
            if not isinstance(data,dict) or data.get('@type')!='ItemList':continue
            for r in data['itemListElement']:
                name=clean(r.get('name'))
                key=(city,re.sub('[^a-z0-9]','',name.casefold()))
                profile=link(r.get('url'))
                if not key[1] or not profile or urlsplit(profile).hostname!=urlsplit(url).hostname:continue
                row=output.setdefault(key,dict(city=city,name=name,sector='',sources=[],observed=stamp))
                if int(n) not in row['sources']:row['sources'].append(int(n))
                row['profile']=profile
                totals[int(n)]+=1
    rows=sorted(output.values(),key=lambda x:(not x.get('career'),not x.get('leads'),x['name'].casefold()))
    used={r['city'] for r in rows}
    print(totals,len(rows),len(used),sum(bool(r.get('career')) for r in rows),sum(len(r.get('leads',[])) for r in rows))
    return dict(sources=sources,points={c:p for c,p in points.items() if c in used},rows=rows)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshots',type=Path)
    parser.add_argument('geonames',type=Path)
    args=parser.parse_args()
    sources=json.loads((assets/'directory-sources.json').read_text(encoding='utf8'))
    with sqlite3.connect(args.geonames.resolve().as_uri()+'?mode=ro',uri=True) as db:
        catalog=collect(args.snapshots,sources,db)
    out=assets/'startup-index.json'
    tmp=out.with_suffix('.tmp')
    tmp.write_text(json.dumps(catalog,separators=(',',':'),ensure_ascii=False),encoding='utf8')
    tmp.replace(out)
