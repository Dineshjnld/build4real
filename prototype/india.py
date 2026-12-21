"""Read-only Indian locality lookups, without visitor tracking."""
import sqlite3,math
from build_india import target,norm
from contextlib import closing
from functools import lru_cache

fields="""SELECT p.id,p.name,r.name AS region,d.name AS district,p.lon,p.lat,p.updated
 FROM places p JOIN regions r ON p.region=r.code
 LEFT JOIN districts d ON d.code=p.district AND p.region=d.region """
def distance(lat,lon,a,b):
    x=math.sin(math.radians(a-lat)/2)**2+math.cos(math.radians(lat))*math.cos(math.radians(a))*math.sin(math.radians(b-lon)/2)**2
    return 12742*math.asin(min(1,math.sqrt(x)))

@lru_cache(maxsize=1)
def metadata():
    with closing(sqlite3.connect(target.as_uri()+'?mode=ro',uri=True)) as db:
        return db.execute('SELECT r.code,r.name,count(*),r.date FROM regions r JOIN places p ON p.region=r.code GROUP BY r.code ORDER BY r.name').fetchall()

def lookup(args):
    if not isinstance(args,dict):raise ValueError()
    region=args.get('region','')
    if region and region not in [row[0] for row in metadata()]:raise ValueError()
    with closing(sqlite3.connect(target.as_uri()+'?mode=ro',uri=True)) as db:
        db.row_factory=sqlite3.Row
        if 'lat' in args:
            lat,lon=float(args['lat']),float(args['lon'])
            if not 5<=lat<=38 or not 67<=lon<=99:raise ValueError()
            db.create_function('km',2,lambda a,b:distance(lat,lon,a,b))
            sql=fields+'WHERE p.lat BETWEEN ? AND ? AND p.lon BETWEEN ? AND ? ORDER BY km(p.lat,p.lon) LIMIT 8'
            rows=db.execute(sql,(lat-.35,lat+.35,lon-.42,lon+.42))
            return {'places':[dict(r,km=round(distance(lat,lon,r['lat'],r['lon']),2)) for r in rows]}
        term=norm(args.get('term',''))
        if len(term)>100:raise ValueError()
        if term and len(term)<2:return {'places':[]}
        if term:
            sql=fields+'JOIN aliases a ON p.id=a.id WHERE a.term>=? AND a.term<? '
            params=[term,term+chr(0x10ffff)]
            if region:sql+='AND p.region=? ';params.append(region)
            sql+='GROUP BY p.id ORDER BY max(a.term=?) DESC,p.pop DESC,p.id LIMIT 12'
            params.append(term)
        elif region:
            sql=fields+'WHERE p.region=? ORDER BY p.pop DESC LIMIT 12'
            params=[region]
        else:
            return {'regions':metadata()}
        return {'places':[dict(r) for r in db.execute(sql,params)]}
