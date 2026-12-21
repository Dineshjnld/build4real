from build_india import target,norm
from contextlib import closing
import sqlite3,math
from india import distance

def nearest(db,query,code,args):
    lat,lon=args.get('lat'),args.get('lon')
    if type(lat) not in (int,float) or type(lon) not in (int,float) or not -90<=lat<=90 or not -180<=lon<=180:
        raise ValueError()
    # Bound the candidate set before computing great-circle distance.
    angular=100/6371
    dy=math.degrees(angular)
    dx=180 if abs(lat)+dy>=90 else math.degrees(math.asin(math.sin(angular)/math.cos(math.radians(lat))))
    condition='WHERE lat BETWEEN ? AND ? AND (abs(lon-?)<=? OR abs(lon-?)>=?)'
    params=[lat-dy,lat+dy,lon,dx,lon,360-dx]
    if code:
        condition+=' AND country=?'
        params.append(code)
    db.create_function('km',2,lambda y,x:distance(lat,lon,y,x),deterministic=True)
    rows=db.execute(query+condition+' AND km(lat,lon)<=100 ORDER BY km(lat,lon),pop DESC,id LIMIT 8',params)
    return {'places':[dict(r,km=round(distance(lat,lon,r['lat'],r['lon']),2)) for r in rows]}

def lookup_world(args):
    if not isinstance(args,dict) or not isinstance(args.get('term',''),str):raise ValueError()
    code=args.get('country','')
    point='lat' in args or 'lon' in args
    term=norm(args.get('term',''))
    if not isinstance(code,str) or (not code and not point and len(term)<2) or len(term)>100:raise ValueError()
    if code and (len(code)!=2 or not code.isascii() or not code.isalpha()):raise ValueError()
    with closing(sqlite3.connect(target.with_name('world.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        db.row_factory=sqlite3.Row
        query='SELECT c.id,c.name,c.region,c.country,c.lon,c.lat FROM cities c '
        if point:return nearest(db,query,code,args)
        if term and not code:
            if len(term)<=3 and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='prefix_matches'").fetchone():
                entry=db.execute('SELECT ids FROM prefix_matches WHERE term=?',(term,)).fetchone()
                if not entry:return {'places':[]}
                return {'places':[dict(db.execute(query+'WHERE id=?',(ident,)).fetchone()) for ident in entry[0].split(',')]}
            rows=db.execute(query+'''JOIN aliases a ON c.id=a.id WHERE a.term>=? AND a.term<?
                GROUP BY c.id ORDER BY max(a.term=?) DESC,lower(c.name)=? DESC,c.pop DESC,c.id LIMIT 12''',
                (term,term+chr(0x10ffff),term,term))
            return {'places':[dict(r) for r in rows]}
        if term:
            rows=db.execute(query+'''JOIN aliases a ON c.id=a.id WHERE a.country=? AND a.term>=? AND a.term<?
             GROUP BY c.id ORDER BY max(a.term=?) DESC,c.pop DESC,c.id LIMIT 15''',(code,term,term+chr(0x10ffff),term))
        else:
            rows=db.execute(query+'WHERE c.country=? ORDER BY c.pop DESC LIMIT 15',(code,))
        return {'places':[dict(r) for r in rows]}

def map_labels(args):
    """Population-ranked context only. No user or opportunity data."""
    if not isinstance(args,dict):raise ValueError()
    bounds=args.get('bounds')
    if not isinstance(bounds,list) or len(bounds)!=4 or not all(type(x) in (float,int) for x in bounds):
        raise ValueError()
    w,s,e,n=bounds
    if not -180<=w<e<=180 or not -86<=s<n<=86:raise ValueError()
    with closing(sqlite3.connect(target.with_name('world.sqlite').as_uri()+'?mode=ro',uri=True)) as db:
        rows=db.execute('''SELECT name,lon,lat,pop FROM cities
            WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ? AND pop>0
            ORDER BY pop DESC,id LIMIT 200''',(s,n,w,e))
        return {'labels':[list(r) for r in rows]}
