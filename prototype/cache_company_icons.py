"""Optional offline build step for company map icons. Only public directory domains.

Never send local searches, user profiles, private hosts or visitor identifiers.
Store small, unmodified PNG favicons as local city bundles for the map.
"""
import base64, collections, concurrent.futures, io, json, re, threading, time
from pathlib import Path
from urllib.parse import urlsplit
import requests
from PIL import Image

assets=Path(__file__).resolve().parent/'assets'
blocked={'linkedin.com','facebook.com','x.com','instagram.com','youtube.com','twitter.com',
         'cie.iiit.ac.in','venturecenter.co.in','github.com','linktr.ee','notion.site'}

workers=threading.local()

def lookup(host):
    if not hasattr(workers,'http'):workers.http=requests.Session()
    time.sleep(.18)
    try:
        url='https://www.google.com/s2/favicons?sz=64&domain='+host
        for _ in range(2):
            with workers.http.get(url,timeout=(4,6),allow_redirects=False,stream=True) as res:
                if res.is_redirect:
                    res.content
                    url=res.headers['Location']
                    if not re.match(r'^https://t[0-3]\.gstatic\.com/faviconV2\?',url):return
                    continue
                if res.status_code!=200 or res.headers.get('Content-Type','').split(';')[0]!='image/png':return
                raw=next(res.iter_content(32769),b"")
                if len(raw)>32768:return
                with Image.open(io.BytesIO(raw),formats=['PNG']) as image:
                    if not 16<=image.width==image.height<=128 or image.is_animated:return
                    image.verify()
                return base64.b64encode(raw).decode('ascii')
    except (requests.RequestException,ValueError,OSError,SyntaxError):return

def icon_bundle(icons):
    # Inspect contrast only. PNG bytes stay unchanged.
    dark=[]
    for domain,contents in icons.items():
        with Image.open(io.BytesIO(base64.b64decode(contents)),formats=['PNG']) as im:
            rgba=im.convert('RGBA')
            pixels=rgba.get_flattened_data() if hasattr(rgba,'get_flattened_data') else rgba.getdata()
            if sum(a>60 and min(r,g,b)<190 for r,g,b,a in pixels)<im.width**2*.035 and sum(a>60 for r,g,b,a in pixels)<im.width**2*.8:
                dark.append(domain)
    return {'icons':icons,'dark':sorted(dark)}

def build(city):
    rows=json.loads((assets/'startup-index.json').read_text(encoding='utf8'))['rows']
    sites=set()
    for row in rows:
        if row['city']!=city or not row.get('site'):continue
        host=urlsplit(row['site']).hostname.removeprefix('www.')
        if re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}',host) and host not in blocked:sites.add(host)
    dest=assets/('icons-'+city.lower()+'.json')
    cache=json.loads(dest.read_text())['icons'] if dest.exists() else {}
    def save():
        # Repeated generic placeholder icons are less useful than initials.
        seen=collections.Counter(cache.values())
        icons={k:v for k,v in cache.items() if k in sites and seen[v]<=2}
        temp=dest.with_suffix('.tmp')
        temp.write_text(json.dumps(icon_bundle(icons),separators=(',',':'),sort_keys=True),encoding='ascii')
        temp.replace(dest)
        print(city,len(icons),'icons for',len(sites),'public domains',flush=True)
    hosts=sorted(sites-cache.keys(),key=lambda h:(h not in {'darwinbox.com','razorpay.com','swiggy.com','bhanzu.com','skyroot.in'},h))
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        for i,(host,value) in enumerate(zip(hosts,pool.map(lookup,hosts)),1):
            if value:cache[host]=value
            if i in (6,50) or i%150==0:save()
    save()

if __name__=='__main__':
    for city in ['Hyderabad','Bengaluru','Pune','Chennai']:build(city)
