"""Refresh approved public Greenhouse, Lever, and Ashby boards. Never fetch listing URLs."""
import json, re, html, os, tempfile,threading,time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
from feed_store import publish
import hyd_jobs

from urllib.request import build_opener,HTTPRedirectHandler,Request

assets=Path(__file__).with_name('assets')
destination=assets/'jobs.json'
boards={'doordashindia':'DoorDash India','accordionindia':'Accordion India',
        'redwoodsoftware':'Redwood Software','envoyglobalinc':'Envoy Global','gitlab':'GitLab',
        'coherehealth':'Cohere Health','zenoti':'Zenoti','twilio':'Twilio',
        'stripe':'Stripe','groww':'Groww','druva':'Druva','mongodb':'MongoDB','elastic':'Elastic'}
lever_boards={'palantir':'Palantir','plaid':'Plaid','mistral':'Mistral AI','wealthfront':'Wealthfront'}
ashby_boards={'linear':'Linear','ramp':'Ramp','notion':'Notion','vercel':'Vercel'}
all_boards={**hyd_jobs.employers,**boards,**lever_boards,**ashby_boards}
# These boards use a branded destination. Enforce exact paths, including the job ID.
branded={
    'stripe':('https://stripe.com/jobs/search','https://stripe.com/jobs/search?gh_jid={}'),
    'groww':('https://job-boards.eu.greenhouse.io/groww','https://job-boards.eu.greenhouse.io/groww/jobs/{}'),
    'mongodb':('https://www.mongodb.com/careers','https://www.mongodb.com/careers/job/?gh_jid={}'),
    'druva':('https://www.druva.com/why-druva/explore/careers','https://www.druva.com/why-druva/explore/careers/jobs/{0}/?gh_jid={0}'),
    'elastic':('https://jobs.elastic.co/jobs','https://jobs.elastic.co/jobs?gh_jid={0}&gh_jid={0}')
}
def destinations(board,key):
    if board in hyd_jobs.employers:return hyd_jobs.links(board,key)
    if board in lever_boards:
        base='https://jobs.lever.co/'+board
        return base,base+'/'+key
    if board in ashby_boards:
        base='https://jobs.ashbyhq.com/'+board
        return base,base+'/'+key
    base='https://job-boards.greenhouse.io/'+board
    career,template=branded.get(board,(base,base+'/jobs/{}'))
    return career,template.format(key)
places={c.casefold():c for c in json.loads((assets/'hubs.json').read_text('utf8'))}
places.update({'bangalore':'Bengaluru','new york city':'New York','nyc':'New York',
               'sf':'San Francisco','gurugram':'Gurugram','gurgaon':'Gurugram',
               'new delhi':'Delhi','bengaluru':'Bengaluru'})
INDIA_CITIES={'Hyderabad','Gurugram','Bengaluru','Chennai','Delhi','Mumbai','Pune','Noida','Kolkata',
              'Ahmedabad','Jaipur','Kochi','Indore','Coimbatore','Visakhapatnam','Vijayawada',
              'Tirupati','Nellore','Kakinada','Guntur','Warangal'}
skills=['Python','React','Java','JavaScript','Rust','PostgreSQL','SQL','Go','TypeScript','Node.js',
        'AWS','Azure','Kubernetes','Terraform','Tableau','Excel','Power BI','C++','Scala','Salesforce','NetSuite']
NON_TECH_TITLE=re.compile(
    r'\b(account executive|bdr|sdr|business development|sales|recruiter|talent|payroll|people ops|'
    r'employee experience|workplace|accounting|accountant|controller|audit|billing|collections|'
    r'legal|immigration|marketing|customer experience|content operations)\b',re.I)
ENG_TITLE=re.compile(
    r'\b(engineer|developer|architect|devops|sre|sdet|scientist|data|analytics|analyst|'
    r'infrastructure|platform|security)\b',re.I)
BOILERPLATE_HEADING=re.compile(
    r'\b(?:about (?:mongodb|doordash|stripe|envoy|gitlab|cohere|zenoti|twilio|redwood|druva|elastic|accordion|groww)'
    r'|equal (?:opportunity|employment)|life at\b)',re.I)
def extract_skills(title,text):
    clean=text
    m=BOILERPLATE_HEADING.search(clean)
    if m and m.start()>120:
        clean=clean[:m.start()]
    clean=re.sub(r'[^.!?\n]*\b(?:runs?|hosted|available)\s+(?:on|across)\s+(?:aws|azure)[^.!?\n]*[.!?]?',' ',clean,flags=re.I)
    non_tech=bool(NON_TECH_TITLE.search(title))
    eng=bool(ENG_TITLE.search(title))
    pure_swe=bool(re.search(r'\b(software engineer|backend|frontend|full[- ]?stack|platform engineer|infrastructure engineer|security engineer|sre|devops)\b',title,re.I))
    found=[]
    for s in skills:
        if s=='Excel':
            explicit=re.search(
                r'(?:\b(?:microsoft|ms)\s+excel\b'
                r'|\bexcel\s+(?:spreadsheets?|modeling|models|macros|formulas|pivot|vlookup|skills|proficiency|and\s+(?:power\s*bi|sql|tableau))\b'
                r'|\b(?:proficiency|proficient|advanced|strong|experience)\s+(?:in|with)\s+(?:[^.\n]{0,30}\b)?excel\b)',
                clean,re.I)
            if pure_swe:
                if re.search(r'\b(?:microsoft|ms)\s+excel\b',clean,re.I):found.append(s)
            elif explicit:
                found.append(s)
            elif not eng and re.search(r'(?<!\bto\s)(?<!\bwill\s)(?<!\bcan\s)(?<!\bcould\s)(?<!\bwould\s)(?<!\bshould\s)(?<!\band\s)(?<!\bwho\s)(?<!\bthat\s)(?<!\byou\s)(?<!\bwe\s)(?<!\bhelp\s)(?<!\bhelps\s)(?<!\bthrive\s)(?<!\bstrive\s)(?<!\bbuilt\s)(?<!\w)Excel(?!\w)',clean):
                if not re.search(r'\b(?:to|will|can|could|would|should|and|who|that|you|we|help|helps|thrive|strive|built to)\s+Excel\b',clean):
                    found.append(s)
        elif s=='SQL':
            scrubbed=re.sub(r'\bsales\s+qualified\s+leads?\b',' ',clean,flags=re.I)
            scrubbed=re.sub(r'\bSQLs?\s*/\s*MQLs?\b|\bMQLs?\s*/\s*SQLs?\b|\bSQL\s+pipeline\b',' ',scrubbed,flags=re.I)
            if non_tech and not eng:
                if re.search(r'(?:\bsql\s+queries\b|\bwriting\s+sql\b|\bpostgresql\b|\bmysql\b|\bnosql\b|'
                             r'\b(?:proficiency|experience)\s+(?:in|with)\s+sql\b|\bsql\s+and\s+python\b|\bsql\s*/\s*python\b)',scrubbed,re.I):
                    found.append(s)
            elif re.search(r'(?<!\w)SQL(?!\w)',scrubbed,re.I):
                found.append(s)
        elif s=='Go':
            if re.search(r'(?<!\w)golang(?!\w)',clean,re.I):
                found.append(s)
            elif eng and re.search(r'(?<!\w)Go(?!\w)(?![- ](?:to[- ]market|live|getter|beyond|fast|further|above|big|far|for|from|into|through|with|out|up|down|back|on|in|to)\b)',clean):
                found.append(s)
            elif re.search(r'(?:\b(?:python|java|rust|typescript|node\.js)[,/]\s*Go\b|\bGo\s*/\s*(?:python|java|rust)|\b(?:python|java|rust)\s*/\s*Go\b)',clean,re.I):
                found.append(s)
        elif s in ('AWS','Azure'):
            if non_tech and not eng:
                if re.search(r'\b(?:experience|proficiency|proficient|certified|hands[- ]on|deploy(?:ing|ment)?|architect(?:ing|ure)?|managing|administering)\s+(?:in|with|on|across)\s+(?:[^.\n]{0,25}\b)?'+re.escape(s)+r'\b',clean,re.I):
                    found.append(s)
            elif re.search(r'(?<!\w)'+re.escape(s)+r'(?!\w)',clean,re.I):
                found.append(s)
        else:
            if re.search(r'(?<!\w)'+re.escape(s)+r'(?!\w)',clean,re.I):
                found.append(s)
    return found
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def fetch_json(url):
    req=Request(url,headers={'User-Agent':'Build4Real-Jobs-Sync/1.0','Accept':'application/json'})
    with build_opener(NoRedirect()).open(req,timeout=15) as r:
        raw=r.read(16*1024*1024+1)
        if len(raw)>16*1024*1024:raise ValueError('size')
        return json.loads(raw)

def fetch(board):
    if board in hyd_jobs.employers:return hyd_jobs.fetch(board,fetch_json,build_opener(NoRedirect()))
    if board in lever_boards:
        data=fetch_json('https://api.lever.co/v0/postings/'+board+'?mode=json')
        if not isinstance(data,list):raise ValueError('format')
        return data
    if board in ashby_boards:
        data=fetch_json('https://api.ashbyhq.com/posting-api/job-board/'+board+'?includeCompensation=true')
        if not isinstance(data.get('jobs'),list):raise ValueError('format')
        return data['jobs']
    data=fetch_json('https://boards-api.greenhouse.io/v1/boards/'+board+'/jobs?content=true')
    if not isinstance(data.get('jobs'),list):raise ValueError('format')
    return data['jobs']

def resolve_location(location,is_remote=False):
    raw=(location or '').strip()
    has_remote=bool(is_remote or re.search(r'\bremote\b',raw,re.I))
    parts=[p.strip() for p in re.split(r'[,;/|()]+',raw) if p.strip()]
    matched_city=None
    for part in parts:
        cleaned=re.sub(r'\b(remote|hybrid|onsite|on-site|in-office)\b','',part,flags=re.I).strip(' -–')
        candidate=places.get(cleaned.casefold())
        if candidate:
            if candidate=='Hyderabad' and 'pakistan' in raw.casefold():
                continue
            matched_city=candidate
            break
    if matched_city:
        return matched_city,('Remote' if has_remote else None)
    if has_remote:
        return 'Remote','Remote'
    return None,None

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

def extract_lever(board,jobs,now):
    rows={}
    for job in jobs:
        key=str(job.get('id') or '').strip()
        if not key or not re.fullmatch(r'[A-Za-z0-9_-]{4,80}',key):continue
        career,target=destinations(board,key)
        hosted_url=str(job.get('hostedUrl') or '').rstrip('/')
        if hosted_url and hosted_url!=target:continue
        cats=job.get('categories') or {}
        loc=str(cats.get('location') or '').strip()
        workplace=str(job.get('workplaceType') or '').lower()
        city,loc_mode=resolve_location(loc,is_remote=(workplace=='remote'))
        if not city:continue
        title=html.unescape(str(job.get('text') or '')).strip()
        if not title or len(title)>180:continue
        desc_parts=[str(job.get('descriptionPlain') or job.get('description') or ''),
                    str(job.get('additionalPlain') or job.get('additional') or '')]
        for lst in (job.get('lists') or []):
            desc_parts.append(str(lst.get('text') or ''))
            desc_parts.append(str(lst.get('content') or ''))
        text=re.sub('<[^>]*>',' ',html.unescape(' '.join(desc_parts)))
        tags=extract_skills(title,text)
        stable=(key,city)
        rows[stable]=dict(id=board+'-'+key,city=city,company=lever_boards[board],role=title,skills=tags,
            years=experience(text),url=target,board=career,feed=board,
            checked=now.isoformat(),deadline=None,source='Lever')
        mode=loc_mode or ('Hybrid' if workplace=='hybrid' else 'On-site' if workplace=='onsite' else arrangement(text))
        if mode:rows[stable]['mode']=mode
    return list(rows.values())

def extract_ashby(board,jobs,now):
    rows={}
    for job in jobs:
        key=str(job.get('id') or '').strip()
        if not key or not re.fullmatch(r'[A-Za-z0-9_-]{4,80}',key):continue
        career,target=destinations(board,key)
        job_url=str(job.get('jobUrl') or '').rstrip('/')
        if job_url and job_url!=target:continue
        loc=str(job.get('location') or '').strip()
        is_remote=bool(job.get('isRemote')) or str(job.get('workplaceType') or '').lower()=='remote'
        city,loc_mode=resolve_location(loc,is_remote=is_remote)
        if not city:continue
        title=html.unescape(str(job.get('title') or '')).strip()
        if not title or len(title)>180:continue
        raw_desc=str(job.get('descriptionPlain') or job.get('descriptionHtml') or '')
        text=re.sub('<[^>]*>',' ',html.unescape(raw_desc))
        tags=extract_skills(title,text)
        stable=(key,city)
        rows[stable]=dict(id=board+'-'+key,city=city,company=ashby_boards[board],role=title,skills=tags,
            years=experience(text),url=target,board=career,feed=board,
            checked=now.isoformat(),deadline=None,source='Ashby')
        wt=str(job.get('workplaceType') or '').lower()
        mode=loc_mode or ('Hybrid' if wt=='hybrid' else 'On-site' if wt in ('onsite','on-site') else arrangement(text))
        if mode:rows[stable]['mode']=mode
    return list(rows.values())

def extract(board,jobs,now):
    if board in hyd_jobs.employers:return hyd_jobs.extract(board,jobs,now,extract_skills,experience)
    if board in lever_boards:
        return extract_lever(board,jobs,now)
    if board in ashby_boards:
        return extract_ashby(board,jobs,now)
    rows={}
    for job in jobs:
        raw=job['absolute_url']
        key=str(job['id'])
        career,target=destinations(board,key)
        if not key.isascii() or not key.isdigit() or raw!=target:continue
        location=(job.get('location') or {}).get('name','').strip()
        city,loc_mode=resolve_location(location)
        if not city:continue
        deadline=job.get('application_deadline')
        if deadline and datetime.fromisoformat(deadline)<=now:continue
        title=html.unescape(job['title']).strip()
        if not title or len(title)>180:continue
        content=html.unescape(job.get('content') or '')
        content=re.sub(r'(?is)<(script|style)\b[^>]*>.*?</\1\s*>|<!--.*?-->',' ',content)
        text=re.sub('<[^>]*>',' ',content)
        tags=extract_skills(title,text)
        stable=(job.get('internal_job_id') or key,city)
        rows[stable]=dict(id=board+'-'+key,city=city,company=boards[board],role=title,skills=tags,
            years=experience(text),url=target,board=career,feed=board,
            checked=now.isoformat(),deadline=deadline,source='Greenhouse')
        mode=loc_mode or arrangement(text)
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
    with ThreadPoolExecutor(max_workers=4) as pool:
        parts=list(pool.map(collect,all_boards))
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
