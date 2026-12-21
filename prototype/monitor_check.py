from tempfile import TemporaryDirectory
from pathlib import Path
from datetime import datetime,timezone,timedelta
import json,threading
from feed_store import publish
from feed_monitor import FeedMonitor
now=datetime.now(timezone.utc)
def stamp(hours):return (now+timedelta(hours=hours)).isoformat()
with TemporaryDirectory() as d:
    for key in ['jobs','events']:
        f=Path(d)/key
        good=dict(feed='down',url='retained',checked=stamp(-20))
        old=[good,dict(good,url='expired',checked=stamp(-24)),dict(good,url='ended',deadline=stamp(-1)),
             dict(good,url='withdrawn',feed='healthy'),dict(good,url='future',checked=stamp(2))]
        f.write_text(json.dumps({key:old,'checked':stamp(-1)}))
        data={key:[],'checked':stamp(0)}
        publish(f,data,key,{'down'})
        assert json.loads(f.read_text())[key]==[dict(good,cached=True)]
        publish(f,{key:[],'checked':stamp(5)},key,{'down'})
        assert not json.loads(f.read_text())[key]
        f.write_text(json.dumps({key:old,'checked':stamp(-1)}))
        publish(f,{key:[],'checked':stamp(0)},key,set())
        assert not json.loads(f.read_text())[key]
print('PASS per-record timestamps, partial outages, deadlines, future checks and empty source')
calls=[]
started=threading.Event()
release=threading.Event()
def jobs():
    calls.append(1)
    started.set()
    release.wait(3)
    return {'boards':[{'available':False}]}
def events():
    calls.append(2)
    raise TimeoutError()
m=FeedMonitor(jobs,events,interval=.1)
assert not m.command('status')['enabled']
m.command('enable')
assert started.wait(2)
m.command('enable')
m.command('disable')
release.set()
with m.lock:
    assert m.lock.wait_for(lambda:not m.running,timeout=3)
assert calls==[1]
m.command('enable')
with m.lock:
    assert m.lock.wait_for(lambda:len(calls)>=5 and not m.running,timeout=3)
    m.command('disable')
assert calls==[1,1,2,1,2] and m.results['events']['state']=='failed' and m.results['jobs']['state']=='partial'
print('PASS recurring checks, duplicate start prevention, in-flight stop and failure isolation')
