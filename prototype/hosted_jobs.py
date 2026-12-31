"""Refresh employer snapshots while the hosted service is awake."""
import time, os, json
from datetime import datetime,timezone
import sync_jobs
from feed_store import publish

def refresh():
    old=json.loads(sync_jobs.destination.read_text('utf8'))
    if (datetime.now(timezone.utc)-datetime.fromisoformat(old['checked'])).total_seconds()<21600:
        return
    result=sync_jobs.snapshot()
    failed={b['board'] for b in result['boards'] if not b['available']}
    if not result['jobs'] or len(failed)>len(result['boards'])//2:
        raise RuntimeError('Too few successful feeds')
    publish(sync_jobs.destination,result,'jobs',failed)
    print('Employer refresh',len(result['jobs']),'roles, unavailable boards',sorted(failed),flush=True)

if __name__=='__main__':
    while True:
        try:
            refresh()
        except Exception as exc:
            print('Employer refresh failed',type(exc).__name__,flush=True)
        if os.environ.get('B4R_FEED_DB'):
            try:
                from referral_catalog import update
                update()
            except Exception as exc:
                print('Referral catalog refresh failed',type(exc).__name__,flush=True)
        time.sleep(3600)
