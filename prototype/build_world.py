"""GeoNames CC BY 4.0 country and city index. Exclude retired AN and CS."""
from build_india import root,target,norm
import sqlite3,urllib.request,zipfile,json
from pathlib import Path

def build():
    root.mkdir(exist_ok=True)
    target.parent.mkdir(parents=True,exist_ok=True)
    for name in ('cities500.zip','countryInfo.txt','admin1CodesASCII.txt'):
        path=root/('admin1.txt' if name=='admin1CodesASCII.txt' else name)
        if not path.exists():urllib.request.urlretrieve('https://download.geonames.org/export/dump/'+name,path)
    regions={r[0]:r[2] for line in (root/'admin1.txt').read_text('utf8').splitlines() if len(r:=line.split('\t'))>=3}
    countries={r[0]:{'name':r[4],'capital':r[5],'count':0} for l in (root/'countryInfo.txt').read_text('utf8').splitlines()
               if not l.startswith('#') and len(r:=l.split('\t'))>=6 and r[0] not in ['CS','AN']}
    path=target.with_name('world.building')
    db=sqlite3.connect(path)
    db.executescript('''
      DROP TABLE IF EXISTS cities;
      DROP TABLE IF EXISTS aliases;
      CREATE TABLE cities(id INTEGER PRIMARY KEY,name TEXT,country TEXT,region TEXT,lon REAL,lat REAL,pop INTEGER);
      CREATE TABLE aliases(country TEXT,term TEXT,id INTEGER);
    ''')
    with zipfile.ZipFile(root/'cities500.zip') as z:
        for line in z.open('cities500.txt'):
            r=line.decode().split('\t')
            code=r[8]
            if code not in countries:continue
            c=countries[code]
            c['count']+=1
            score=int(r[14])+int(r[7]=='PPLC')*10**9
            if score>c.get('score',-1):c.update(score=score,center=[float(r[5]),float(r[4])])
            db.execute('INSERT INTO cities VALUES(?,?,?,?,?,?,?)',(r[0],r[2],code,regions.get(code+'.'+r[10],''),r[5],r[4],r[14]))
            terms={norm(t) for t in [r[1],r[2],*r[3].split(',')] if 1<len(t)<90}
            db.executemany('INSERT INTO aliases VALUES(?,?,?)',[(code,t,r[0]) for t in terms])
    db.executescript('CREATE INDEX search ON aliases(country,term,id);CREATE INDEX top ON cities(country,pop DESC);')
    db.execute('CREATE INDEX latitude ON cities(lat,lon)')
    db.execute('CREATE INDEX global_terms ON aliases(term,id)')
    from build_prefixes import prepare
    prepare(db)
    db.close()
    assert len(countries)==250 and sum(c['count'] for c in countries.values())>200000
    for c in countries.values():c.pop('score',None)
    path.replace(target.with_name('world.sqlite'))
    Path(__file__).with_name('assets').joinpath('countries.json').write_text(json.dumps(countries,ensure_ascii=False),encoding='utf8')
    print(len(countries),sum(c['count'] for c in countries.values()))
if __name__=='__main__':build()
