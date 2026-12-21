"""Build a local GeoNames CC BY 4.0 populated-place search index."""
from pathlib import Path
import os, sqlite3, zipfile, unicodedata, urllib.request
from datetime import datetime,timezone

root=Path(__file__).resolve().parent.parent/'research'
target=Path(os.environ['LOCALAPPDATA'])/'Build4Real'/'india.sqlite'
def norm(text):
    return ''.join(c for c in unicodedata.normalize('NFKD',text.casefold()) if not unicodedata.combining(c)).strip()

def build():
    root.mkdir(exist_ok=True)
    target.parent.mkdir(parents=True,exist_ok=True)
    for name,remote in [('india-geonames.zip','IN.zip'),('admin1.txt','admin1CodesASCII.txt')]:
        if not (root/name).exists():
            urllib.request.urlretrieve('https://download.geonames.org/export/dump/'+remote,root/name)
    states={r[0][3:]:r[2] for line in (root/'admin1.txt').read_text('utf8').splitlines() if (r:=line.split('\t'))[0].startswith('IN.')}
    z=zipfile.ZipFile(root/'india-geonames.zip')
    date=datetime(*z.getinfo('IN.txt').date_time).date().isoformat()
    path=target.with_suffix('.building')
    db=sqlite3.connect(path)
    db.executescript('''
    DROP TABLE IF EXISTS places;
    DROP TABLE IF EXISTS districts;
    DROP TABLE IF EXISTS aliases;
    DROP TABLE IF EXISTS regions;
    CREATE TABLE places(id INTEGER PRIMARY KEY,name TEXT,region TEXT,district TEXT,lat REAL,lon REAL,pop INTEGER,updated TEXT);
    CREATE TABLE districts(region TEXT,code TEXT,name TEXT,PRIMARY KEY(region,code));
    CREATE TABLE aliases(term TEXT,id INTEGER);
    CREATE TABLE regions(code TEXT PRIMARY KEY,name TEXT,date TEXT);
    ''')
    db.executemany('INSERT INTO regions VALUES(?,?,?)',[(k,v,date) for k,v in states.items()])
    for raw in z.open('IN.txt'):
        r=raw.decode().rstrip('\n').split('\t')
        if r[10] not in states:continue
        if r[7]=='ADM2':
            db.execute('INSERT OR REPLACE INTO districts VALUES(?,?,?)',(r[10],r[11],r[2]))
        if r[6]!='P' or r[7] in ('PPLQ','PPLH','PPLW'):continue
        db.execute('INSERT INTO places VALUES(?,?,?,?,?,?,?,?)',(r[0],r[2],r[10],r[11],r[4],r[5],r[14],r[18]))
        names={norm(t) for t in [r[1],r[2],*r[3].split(',')] if 1<len(t)<90}
        db.executemany('INSERT INTO aliases VALUES(?,?)',[(t,r[0]) for t in names])
    db.executescript('CREATE INDEX terms ON aliases(term,id); CREATE INDEX areas ON places(region,pop DESC); CREATE INDEX coords ON places(lat,lon);')
    total,count=db.execute('SELECT count(*),count(distinct region) FROM places').fetchone()
    assert total>500000 and count==36
    print(date,total,count,db.execute("SELECT region,count(*) FROM places WHERE region IN ('02','40') GROUP BY region").fetchall())
    db.close()
    path.replace(target)
if __name__=='__main__':build()
