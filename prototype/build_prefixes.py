"""Small prefix index built once alongside the offline gazetteer."""
import sqlite3
from build_india import target,norm

def prepare(db):
    # GeoNames aliases are inserted in city order. Keep the best 12 per prefix.
    ranks={}
    rows=db.execute('SELECT a.term,c.id,c.pop,c.name FROM aliases a NOT INDEXED JOIN cities c ON c.id=a.id')
    previous=None
    for term,ident,pop,name in rows:
        if ident!=previous:
            canonical=norm(name)
            previous=ident
        for n in (2,3):
            if len(term)<n:break
            prefix=term[:n]
            rank=(int(term==prefix),int(canonical==prefix),int(canonical.startswith(prefix)),pop,-ident)
            best=ranks.setdefault(prefix,{})
            if ident in best:
                best[ident]=max(rank,best[ident])
            elif len(best)<12:best[ident]=rank
            else:
                last=min(best,key=best.get)
                if rank>best[last]:
                    del best[last]
                    best[ident]=rank
    db.execute('BEGIN')
    db.execute('DROP TABLE IF EXISTS prefix_matches')
    db.execute('CREATE TABLE prefix_matches(term TEXT PRIMARY KEY,ids TEXT NOT NULL) WITHOUT ROWID')
    db.executemany('INSERT INTO prefix_matches VALUES(?,?)',((term,','.join(str(i) for i in sorted(best,key=best.get,reverse=True))) for term,best in ranks.items()))
    db.commit()
    print('Indexed',len(ranks),'prefixes')

if __name__=='__main__':
    with sqlite3.connect(target.with_name('world.sqlite'),timeout=20) as db:prepare(db)
