"""Bounded imports from public schedules. No user-provided URLs are fetched."""
import json, os, re, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from feed_store import publish
from urllib.request import build_opener, HTTPRedirectHandler,Request

destination=Path(__file__).with_name('assets')/'events.json'
sources={
    'Codeforces':'https://codeforces.com/api/contest.list?gym=false',
    'Devpost open':'https://devpost.com/api/hackathons?status%5B%5D=open',
    'Devpost upcoming':'https://devpost.com/api/hackathons?status%5B%5D=upcoming'
}
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def fetch(url):
    req=Request(url,headers={'User-Agent':'Build4Real/1.0 (local event directory)','Accept':'application/json'})
    with build_opener(NoRedirect()).open(req,timeout=12) as r:
        raw=r.read(4_000_001)
        if len(raw)>4_000_000:raise ValueError()
        return json.loads(raw)

def submission_window(text):
    parts=text.strip().split(' - ')
    end=parts[-1]
    if end[0].isdigit():end=parts[0].split()[0]+' '+end
    last=datetime.strptime(end,'%b %d, %Y').date()
    start=parts[0] if ',' in parts[0] else parts[0]+', '+str(last.year)
    first=datetime.strptime(start,'%b %d, %Y').date()
    if first>last:raise ValueError()
    return first.isoformat(),last.isoformat()

def parse(source,data,now):
    contests=source=='Codeforces'
    if contests and data.get('status')!='OK':raise ValueError()
    for item in data['result' if contests else 'hackathons']:
        try:
            if contests:
                if item['phase']!='BEFORE' or type(item['id']) is not int:continue
                start=datetime.fromtimestamp(item['startTimeSeconds'],timezone.utc)
                if start<=now or item.get('kind') in ('Official ICPC Contest','Official School Contest'):continue
                if item.get('city') or item.get('country'):continue
                yield dict(name=item['name'][:150],category='Competition',organizer='Codeforces',
                    city='Online',source=source,url='https://codeforces.com/contest/'+str(item['id']),
                    starts=start.isoformat(),duration=int(item['durationSeconds'])//60,kind='start')
            else:
                if item['displayed_location']['location']!='Online' or item.get('invite_only') is not False:continue
                if item['open_state'] not in ('open','upcoming'):continue
                url=item['url'].rstrip('/')
                if not re.fullmatch(r'https://[a-z0-9-]+\.devpost\.com',url) or url=='https://cognizant-agenticweb.devpost.com':continue
                first,last=submission_window(item['submission_period_dates'])
                if last<now.date().isoformat():continue
                yield dict(name=item['title'][:150],category='Hackathon',organizer=(item.get('organization_name') or 'Devpost')[:100],
                    city='Online',source='Devpost',url=url+'/',opens=first,deadline=last,dateOnly=True,kind='submission',
                    themes=[t['name'][:45] for t in item.get('themes',[])[:4]])
        except (KeyError,TypeError,ValueError,OverflowError,IndexError,AttributeError):continue

def snapshot(reader=fetch):
    now=datetime.now(timezone.utc)
    def collect(key):
        try:return [dict(r,feed=key) for r in parse(key,reader(sources[key]),now)],None
        except Exception:return [],key
    with ThreadPoolExecutor(3) as pool:
        parts=list(pool.map(collect,sources))
    unique={e['url']:e for batch,_ in parts for e in batch}
    return dict(checked=now.isoformat(),unavailable=[key for _,key in parts if key],events=list(unique.values()))

lock=threading.Lock()
previous=None
def sync_events():
    global previous
    with lock:
        now=time.monotonic()
        if previous is not None and now-previous<600:return {'cached':True}
        previous=now
    data=snapshot()
    publish(destination,data,'events',set(data['unavailable']))
    return dict(total=len(data['events']),unavailable=data['unavailable'])

if __name__=='__main__':print(sync_events())
