"""Refresh only approved public Greenhouse boards. Never fetch listing URLs."""
import json, re, html, os, tempfile,threading,time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
from feed_store import publish

from urllib.request import build_opener,HTTPRedirectHandler

assets=Path(__file__).with_name('assets')
destination=assets/'jobs.json'
boards={'doordashindia':'DoorDash India','accordionindia':'Accordion India',
        'redwoodsoftware':'Redwood Software','envoyglobalinc':'Envoy Global','gitlab':'GitLab',
        'coherehealth':'Cohere Health','zenoti':'Zenoti','twilio':'Twilio',
        'stripe':'Stripe','groww':'Groww','druva':'Druva','mongodb':'MongoDB','elastic':'Elastic'}
# These boards use a branded destination. Enforce exact paths, including the job ID.
branded={
    'stripe':('https://stripe.com/jobs/search','https://stripe.com/jobs/search?gh_jid={}'),
    'groww':('https://job-boards.eu.greenhouse.io/groww','https://job-boards.eu.greenhouse.io/groww/jobs/{}'),
    'mongodb':('https://www.mongodb.com/careers','https://www.mongodb.com/careers/job/?gh_jid={}'),
    'druva':('https://www.druva.com/why-druva/explore/careers','https://www.druva.com/why-druva/explore/careers/jobs/{0}/?gh_jid={0}'),
    'elastic':('https://jobs.elastic.co/jobs','https://jobs.elastic.co/jobs?gh_jid={0}&gh_jid={0}')
}
def destinations(board,key):
    base='https://job-boards.greenhouse.io/'+board
    career,template=branded.get(board,(base,base+'/jobs/{}'))
    return career,template.format(key)
places={c.casefold():c for c in json.loads((assets/'hubs.json').read_text('utf8'))}
places.update({'bangalore':'Bengaluru','new york city':'New York','gurugram':'Gurugram','gurgaon':'Gurugram'})
skills=['Python','React','Java','JavaScript','Rust','PostgreSQL','SQL','Go','TypeScript','Node.js',
        'AWS','Azure','Kubernetes','Terraform','Tableau','Excel','Power BI','C++','Scala','Salesforce','NetSuite']
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def fetch(board):
    with build_opener(NoRedirect()).open('https://boards-api.greenhouse.io/v1/boards/'+board+'/jobs?content=true',timeout=15) as r:
        raw=r.read(16*1024*1024+1)
        if len(raw)>16*1024*1024:raise ValueError('size')
        data=json.loads(raw)
        if not isinstance(data.get('jobs'),list):raise ValueError('format')
        return data['jobs']

def arrangement(text):
    """Accept explicit role declarations or employer workplace tags."""
    text=' '.join(html.unescape(text).lower().split())
    modes=set(re.findall(
        r'(?:\b(?:this|the) (?:role|position|job) (?:is|will be) (?:fully )?'
        r'|\bthis is (?:a|an) (?:fully )?(?=[\w-]+ (?:position|role|job)\b)'
        r'|\ball of our roles are |\b(?:work arrangement|work model|workplace type): ?)'
        r'(hybrid|remote|on[- ]?site|in[- ]office)\b(?=[.,;!)]|$| (?:with|in|at|based|position|role|job|and requires)\b)',text))
    modes.update(re.findall(r'#li-(remote|hybrid|onsite)\b',text))
    normalized={m.title() if m in ('hybrid','remote') else 'On-site' for m in modes}
    if len(normalized)!=1 or re.search(r'\b(?:remote|hybrid|on[- ]?site)\s*(?:/|or)\s*(?:remote|hybrid|on[- ]?site)\b',text):
        return None
    return normalized.pop()

def experience(text):
    """Return one explicit experience range. A null upper bound means a minimum."""
    text=' '.join(html.unescape(text).lower().split())
    if len(re.findall(r'\b\d+\s*\+?\s*(?:years?|yrs?)\b',text))!=1:return None
    match=re.search(
        r'(?<![\w.\-–/])(?:(minimum of|at least|minimum)\s+)?(\d{1,2})'
        r'(?:\s*(?:-|–|to)\s*(\d{1,2}))?(\s*\+)?\s+years? of '
        r'(?:(?:relevant|industry|professional|work|hands-on|full-time|progressive|software development) )?experience\b',text)
    if not match:return None
    prefix,low,high,plus=match.groups()
    before=text[:match.start()].rstrip()
    if re.search(r'(?:backed by|including|with over|more than|preferred:|ideally|company has|\d+\s*[-–/]|or)\s*$',before):return None
    if re.match(r'\s+(?:preferred|is preferred|is a plus|would be)',text[match.end():]):return None
    if high and (plus or prefix):return None
    if not high and not (plus or prefix):return None
    if not int(low)<=int(high or 80)<=80:return None
    return [int(low),int(high) if high else None]

def extract(board,jobs,now):
    rows={}
    for job in jobs:
        raw=job['absolute_url']
        key=str(job['id'])
        career,target=destinations(board,key)
        if not key.isascii() or not key.isdigit() or raw!=target:continue
        location=job['location']['name'].strip()
        city=places.get(location.split(',')[0].strip().casefold())
        if not city or re.search(r'\b(remote|hybrid|or)\b|[;/]',location,re.I):continue
        if any(x.strip().casefold() in places for x in location.split(',')[1:]):continue
        if city=='Hyderabad' and location not in ('Hyderabad','Hyderabad, India','Hyderabad, Telangana, India'):continue
        if board in branded and city not in ('Hyderabad','Gurugram','Bengaluru','Chennai','Delhi','Mumbai','Pune'):continue
        deadline=job.get('application_deadline')
        if deadline and datetime.fromisoformat(deadline)<=now:continue
        title=html.unescape(job['title']).strip()
        if not title or len(title)>180:continue
        content=html.unescape(job.get('content') or '')
        content=re.sub(r'(?is)<(script|style)\b[^>]*>.*?</\1\s*>|<!--.*?-->',' ',content)
        text=re.sub('<[^>]*>',' ',content)
        tags=[s for s in skills if re.search(r'(?<!\w)'+re.escape(s)+r'(?!\w)',text,0 if s=='Go' else re.I)]
        stable=(job.get('internal_job_id') or key,city)
        rows[stable]=dict(id=board+'-'+key,city=city,company=boards[board],role=title,skills=tags,
            years=experience(text),url=target,board=career,feed=board,
            checked=now.isoformat(),deadline=deadline,source='Greenhouse')
        mode=arrangement(text)
        if mode:rows[stable]['mode']=mode
    return list(rows.values())

def snapshot(reader=fetch):
    now=datetime.now(timezone.utc)
    def collect(b):
        try:
            raw=reader(b)
            return extract(b,raw,now),dict(board=b,available=True,received=len(raw))
        except Exception as e:
            return [],dict(board=b,available=False,reason=type(e).__name__)
    with ThreadPoolExecutor(max_workers=3) as pool:
        parts=list(pool.map(collect,boards))
    return dict(checked=now.isoformat(),boards=[s for _,s in parts],jobs=[r for rows,_ in parts for r in rows])

refresh_lock=threading.Lock()
last_attempt=None
def refresh():
    global last_attempt
    with refresh_lock:
        now=time.monotonic()
        if last_attempt is not None and now-last_attempt<600:
            return {'cached':True}
        last_attempt=now
    result=snapshot()
    publish(destination,result,'jobs',{s['board'] for s in result['boards'] if not s['available']})
    return {'boards':result['boards'],'total':len(result['jobs'])}

if __name__=='__main__':print(refresh())
