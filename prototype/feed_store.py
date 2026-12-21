"""Retain only unexpired evidence for unavailable feeds, preserving original check times."""
import json,os,tempfile
from datetime import datetime,timedelta

def publish(path,data,key,failed):
    now=datetime.fromisoformat(data['checked'])
    records=data[key]
    for row in records:
        row.setdefault('checked',data['checked'])
    if failed:
        try:
            old=json.loads(path.read_text('utf8'))
            seen={r['url'] for r in records}
            for row in old[key]:
                feed=row.get('feed') or (row.get('board') or '').split('/')[-1] or row.get('source')
                if feed not in failed or row['url'] in seen:continue
                stamp=row.get('checked',old['checked'])
                if not timedelta()<=now-datetime.fromisoformat(stamp)<timedelta(days=1):continue
                deadline=row.get('starts') if row.get('kind')=='start' else row.get('deadline')
                if deadline:
                    if row.get('dateOnly'):
                        if deadline<now.date().isoformat():continue
                    elif datetime.fromisoformat(deadline)<=now:continue
                records.append(dict(row,checked=stamp,cached=True))
                seen.add(row['url'])
        except (OSError,KeyError,TypeError,ValueError,AttributeError):pass
    with tempfile.NamedTemporaryFile('w',encoding='utf8',dir=path.parent,delete=False) as f:
        try:json.dump(data,f,ensure_ascii=False,separators=(',',':'))
        except Exception:
            f.close()
            os.unlink(f.name)
            raise
    try:os.replace(f.name,path)
    finally:
        if os.path.exists(f.name):os.unlink(f.name)
