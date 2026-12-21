"""Check fixed, reviewed employer pages. Never follow submitted URLs."""
import json,os,re,tempfile,urllib.request
from html.parser import HTMLParser
from datetime import datetime,timezone
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

destination=Path(__file__).with_name('assets')/'employers.json'
sources=[
 ('Guntur','GK Web Technologies','Web development and marketing','www.gkwebtech.com/career.html',[]),
 ('Kakinada','Knight21 Digi Hub','Mobile apps and marketing','knight21.in/careers',[
  ('App Developer','On-site',['Flutter','React Native','Java','Kotlin','Swift'],[0,1],'0-1 year')]),
 ('Kakinada','Krify','Web and mobile development','krify.com/careers/',[]),
 ('Kakinada','Spondias','Cloud and software engineering','www.spondias.com/careers',[]),
 ('Tirupati','Intixus Technologies','Business software','intixus.com/careers/',[
  ('Software Engineer','Hybrid',['Full-stack'],None,'Tirupati / Hybrid'),
  ('Implementation Consultant','Field',['Implementation'],None,'Tirupati / Field')]),
 ('Tirupati','H&G NextGen','Web and mobile development','handgnextgenpvtltd.com/careers/',[]),
 ('Warangal','CodeVel','Custom software and mobile apps','www.codevel.com/careers',[]),
 ('Nellore','Tech Minds IT Solutions','Web and mobile development','www.techmindsit.com/careers/',[
  ('Frontend Developer','Remote',['React','TypeScript','Tailwind CSS','REST APIs','Git'],[0,2],'0–2 years Nellore / Remote'),
  ('Backend Developer','Remote',['Node.js','Express','PostgreSQL','MongoDB','REST APIs'],[0,2],'0–2 years Nellore / Remote'),
  ('Mobile App Developer','Remote',['React Native','Flutter','Firebase','REST APIs'],[0,2],'0–2 years Nellore / Remote'),
  ('Digital Marketing Executive',None,['SEO','Google Ads','Social Media Marketing','Analytics'],[0,2],'0–2 years Nellore')]),
 ('Warangal','Nevatrix','Web development and digital marketing','nevatrix.com/careers',[])
]
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts=[]
        self.skip=False
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','template','noscript'):self.skip=True
    def handle_endtag(self,tag):
        if tag in ('script','style','template','noscript'):self.skip=False
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)

def download(url):
    with urllib.request.build_opener(NoRedirect).open(urllib.request.Request(url,headers={'User-Agent':'Build4Real/1.0 (employer directory link check)'}),timeout=12) as r:
        if r.status!=200 or r.headers.get_content_type()!='text/html':raise ValueError()
        body=r.read(2_000_001)
        if len(body)>2_000_000:raise ValueError()
        return body.decode('utf8','replace')

def check(source,reader=download):
    city,name,sector,path,roles=source
    url='https://'+path
    page=Page()
    page.feed(reader(url))
    text=' '.join(' '.join(page.parts).split()).casefold()
    if not all(x.casefold() in text for x in (city,name.split()[0],'career')):raise ValueError()
    checked=datetime.now(timezone.utc).isoformat()
    jobs=[]
    for title,mode,skills,years,signal in roles:
        for match in re.finditer(re.escape(title.casefold()),text):
            block=text[match.start():match.start()+650].split('apply for this role',1)[0]
            for other,*_ in roles:
                if other!=title:block=block.split(other.casefold(),1)[0]
            if city.casefold() not in block[:170] or signal.casefold() not in block[:180]:continue
            if not all(s.casefold() in block for s in skills+([mode] if mode else [])):continue
            if any(x in block[:180] for x in ['closed','expired','no longer','filled']):continue
            jobs.append(dict(id='page-'+path.split('/')[0]+'-'+title.lower().replace(' ','-'),role=title,company=name,
                             city=city,sector=sector,url=url,skills=skills,years=years,mode=mode,checked=checked))
            break
    return dict(city=city,name=name,sector=sector,careers=url,checked=checked,jobs=jobs)

def refresh():
    def one(source):
        try:return check(source)
        except Exception as e:
            print(source[1],type(e).__name__)
    with ThreadPoolExecutor(4) as pool:
        records=[r for r in pool.map(one,sources) if r]
    if not records:raise RuntimeError('No employer page confirmed')
    confirmed={r['careers'] for r in records}
    missing={'https://'+src[3] for src in sources}-confirmed
    cached=[]
    if missing and destination.exists():
        try:
            for old in json.loads(destination.read_text('utf8')):
                if old['careers'] not in missing:continue
                age=(datetime.now(timezone.utc)-datetime.fromisoformat(old['checked'])).total_seconds()
                if 0<=age<30*86400:
                    cached.append(dict(old,cached=True,jobs=[dict(j,cached=True) for j in old['jobs']] if age<7*86400 else []))
        except (OSError,ValueError,TypeError,KeyError):cached=[]
    records.extend(cached)
    with tempfile.NamedTemporaryFile('w',dir=destination.parent,encoding='utf8',delete=False) as f:
        json.dump(records,f,ensure_ascii=False,indent=2)
    os.replace(f.name,destination)
    for r in records:print(r['name'],r['city'],len(r['jobs']))

    return dict(unavailable=sorted(missing),cached=len(cached))

if __name__=='__main__':refresh()

