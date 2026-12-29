"""Bounded samples from employer career sites. Never send profile data."""
import html,re
from urllib.request import Request
from urllib.error import HTTPError
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone

employers={'amazon':'Amazon','microsoft':'Microsoft','oracle':'Oracle','wipro':'Wipro'}
roots={'amazon':'https://www.amazon.jobs/en','microsoft':'https://apply.careers.microsoft.com',
       'oracle':'https://careers.oracle.com/en/sites/jobsearch','wipro':'https://careers.wipro.com'}
paths={'amazon':'/jobs/{}','microsoft':'/careers/job/{}','oracle':'/job/{}','wipro':'/job/{}/'}
oracle='https://eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJob'
ms=roots['microsoft']+'/api/pcsx/'

def links(board,key):
    pattern=r'Hyderabad-[A-Za-z0-9_-]+/[0-9]+' if board=='wipro' else '[0-9]+'
    if not re.fullmatch(pattern,key):raise ValueError('Invalid listing identifier')
    root=roots[board]
    return root,root+paths[board].format(key)

def clean(value):
    return ' '.join(re.sub('<[^>]*>',' ',html.unescape(value or '')).split())

def fetch(board,get,opener):
    def page(url):
        with opener.open(Request(url,headers={'User-Agent':'Build4Real-Jobs-Sync/1.0'}),timeout=10) as r:
            return r.read(3000000).decode('utf8')
    def details(key):
        try:
            if board=='wipro':
                try:s=page(links(board,key)[1])
                except HTTPError as exc:
                    path=exc.headers.get('Location','')
                    slug=key.split('/')[0]
                    if exc.code not in (301,302) or not re.fullmatch('/job/'+re.escape(slug)+r'/[0-9]+-en_US/',path):raise
                    s=page(roots[board]+path)
                title=re.search(r'itemprop="title"[^>]*>([^<]+)',s)
                if not title or 'JobPosting' not in s:return
                return key,title[1],s.split('itemprop="description"',1)[1].split('Apply now')[0],None
            links(board,key)
            if board=='microsoft':
                j=get(ms+'position_details?position_id='+key+'&domain=microsoft.com')['data']
                if str(j['id'])!=key or 'Hyderabad, TS, IN' not in j['standardizedLocations']:return
                return key,j['name'],j['jobDescription'],None
            j=get(oracle+'RequisitionDetails?onlyData=true&finder=ById;Id='+key+',siteNumber=CX_45001')['items'][0]
            if str(j['Id'])!=key or 'HYDERABAD' not in str(j['PrimaryLocation']).upper():return
            return key,j['Title'],' '.join(j.get(k) or '' for k in ['ExternalDescriptionStr','ExternalQualificationsStr']),j.get('PostingEndDate')
        except (ValueError,IndexError,KeyError,OSError,TypeError):return
    if board=='amazon':
        rows=get(roots[board]+'/search.json?normalized_location%5B%5D=Hyderabad%2C%20Telangana%2C%20IND&result_limit=100')['jobs']
        return [(str(j['id_icims']),j['title'],j['basic_qualifications'],None) for j in rows
                if j['normalized_location']=='Hyderabad, Telangana, IND' and j['job_path'].startswith('/en/jobs/'+str(j['id_icims'])+'/')]
    if board=='wipro':
        keys=re.findall(r'<loc>https://careers\.wipro\.com/job/(Hyderabad-[A-Za-z0-9_-]+/[0-9]+)/</loc>',page(roots[board]+'/sitemap.xml'))
        keys.sort(key=lambda k:('Developer' not in k and 'Engineer' not in k,-int(k.split('/')[-1])))
    elif board=='microsoft':
        keys=[str(j['id']) for j in get(ms+'search?domain=microsoft.com&query=software&location=Hyderabad&start=0')['data']['positions']
              if 'Hyderabad, TS, IN' in j['standardizedLocations']]
    else:
        data=get(oracle+'Requisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber=CX_45001,keyword=Hyderabad,limit=100')
        keys=[str(j['Id']) for j in data['items'][0]['requisitionList'] if j['PrimaryLocation'].upper().startswith('HYDERABAD,')]
    with ThreadPoolExecutor(2) as pool:
        rows=list(filter(None,pool.map(details,list(dict.fromkeys(keys))[:10])))
    if not rows:raise ValueError('No validated detail pages')
    return rows

def extract(board,rows,now,skills,experience):
    result={}
    for key,title,description,end in rows:
        root,url=links(board,key)
        if end:
            date=datetime.fromisoformat(end)
            if (date if date.tzinfo else date.replace(tzinfo=timezone.utc))<=now:continue
        text=clean(description)
        title=clean(title)
        if not title or len(title)>180:continue
        years=experience(text)
        # A single explicit lower bound in the supplied qualifications.
        if not years and board in ('amazon','microsoft'):
            bounds=re.findall(r'\b(\d{1,2})\+ years? (?:of |experience)',text,re.I)
            if len(bounds)==1 and len(re.findall(r'\b\d+\+? years?',text,re.I))==1 and int(bounds[0])<=60:
                years=[int(bounds[0]),None]
        result[key]=dict(id=board+'-'+key,city='Hyderabad',company=employers[board],role=title,
            skills=skills(title,text),years=years,url=url,board=root,feed=board,
            checked=now.isoformat(),deadline=end,source='Employer careers')
    return list(result.values())
