"""Index approved publisher snapshots for matching. Does not crawl or call models."""
import csv
import io
import json
import os
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

import sync_jobs
from sync_employers import sources
from devdb import base, port
from db_connection import libpq_environment

ASSETS = Path(__file__).with_name('assets')
PAGES = {
    ('https://' + path, name, city, title): (skills, years)
    for city, name, _, path, roles in sources
    for title, _, skills, years, _ in roles
}


def stamp(value):
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        raise ValueError('Expected a timestamp with timezone')
    return dt


def eligible(row, source, now):
    if row.get('cached') or source.get('cached'):
        return None
    name, role, city = (row[k] for k in ('company', 'role', 'city'))
    if any(not isinstance(x, str) or not x or x != x.strip() or not x.isprintable()
           or ' · ' in x for x in (name, role, city)):
        return None
    key, url, skills, years = (row[k] for k in ('id', 'url', 'skills', 'years'))
    if not isinstance(skills,list) or not skills or len(role)>180:
        return None
    if years is not None:
        low, high = years
        if type(low)!=int or not 0<=low<=80 or (high is not None and (type(high)!=int or not low<=high<=80)):
            return None
    else:
        low = high = None
    checked = stamp(row['checked'])
    parent = stamp(source['checked'])
    if 'boards' in source:
        feed = row.get('feed')
        if not isinstance(feed, str) or not feed:
            feed, job_key = key.rsplit('-', 1)
        else:
            if not key.startswith(feed + '-'):
                return None
            job_key = key[len(feed) + 1:]
        all_boards = getattr(sync_jobs, 'all_boards', sync_jobs.boards)
        if feed not in all_boards or not job_key or not job_key.isascii():
            return None
        if feed in sync_jobs.boards and not job_key.isdigit():
            return None
        board_url, job_url = sync_jobs.destinations(feed, job_key)
        valid_cities = set(sync_jobs.places.values()) | {'Remote'}
        if not (name == all_boards[feed]
                and city in valid_cities
                and row.get('board') == board_url and url == job_url
                and all(s in sync_jobs.skills for s in skills)
                and any(b.get('board') == feed and b.get('available') is True for b in source['boards'])):
            return None
        lifetime=timedelta(days=14)
    else:
        if (source['careers'],source['name'],source['city'])!=(url,name,city):
            return None
        if PAGES.get((url,name,city,role))!=(skills,years):
            return None
        if key!='page-'+url.split('/')[2]+'-'+role.lower().replace(' ','-'):
            return None
        lifetime=timedelta(days=7)
    until=min(checked,parent)+lifetime
    if row.get('deadline'):
        until=min(until,stamp(row['deadline']))
    if max(checked,parent)>now or until<=now:
        return None
    return (key,' · '.join((name,role,city)),url,skills,checked.isoformat(),until.isoformat(),low,high)


def collect(feed, pages, now):
    result={}
    duplicates=set()
    for source in [feed,*pages]:
        if not isinstance(source,dict) or not isinstance(source.get('jobs'),list):
            continue
        for row in source['jobs']:
            try:
                item=eligible(row,source,now)
            except (KeyError,AttributeError,TypeError,ValueError,OverflowError):
                continue
            if item:
                if item[0] in result:
                    duplicates.add(item[0])
                result[item[0]]=item
    return [result[k] for k in sorted(result) if k not in duplicates]


def publish(rows):
    # COPY data stays separate from SQL syntax. All skill strings come from
    # reviewed lists. The feed role has no access to any member table.
    buf=io.StringIO()
    buf.write("BEGIN; SET LOCAL lock_timeout='3s'; LOCK TABLE referral_catalog IN ROW EXCLUSIVE MODE;\n")
    buf.write('DELETE FROM referral_catalog;\nCOPY referral_catalog(key,job,url,skills,checked,valid_until,min_years,max_years) FROM STDIN CSV;\n')
    writer=csv.writer(buf,lineterminator='\n')
    for key,job,url,skills,checked,until,low,high in rows:
        writer.writerow((key,job,url,'{'+','.join(skills)+'}',checked,until,low,high))
    buf.write("\\.\nNOTIFY b4r_referrals, 'catalog'; COMMIT;\n")
    keep=('PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME')
    env={key:os.environ[key] for key in keep if key in os.environ}
    remote=os.environ.get('B4R_FEED_DB')
    if remote:
        env.update(libpq_environment(remote))
    else:
        env.update(PGHOST='127.0.0.1',PGPORT=port,PGUSER='b4r_feed',
                   PGPASSWORD=(base/'b4r_feed-password').read_text().strip(),
                   PGDATABASE='postgres',PGSSLMODE='disable',PGCLIENTENCODING='UTF8')
    result=subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1'],env=env,input=buf.getvalue().encode(),
                          capture_output=True,timeout=10)
    if result.returncode:
        raise RuntimeError('Could not commit referral catalog')


def read(name,default):
    try:
        value=json.loads((ASSETS/name).read_text(encoding='utf8'))
        return value if isinstance(value,type(default)) else default
    except (OSError,ValueError):
        return default


def update(previous=None):
    rows=collect(read('jobs.json',{}),read('employers.json',[]),datetime.now(timezone.utc))
    if previous is None and not rows:
        raise RuntimeError('No validated referral listings were available; the existing catalog was left unchanged.')
    if rows!=previous:
        publish(rows)
        print('Referral catalog updated:',len(rows),'eligible listings',flush=True)
    return rows


if __name__=='__main__':
    update()
