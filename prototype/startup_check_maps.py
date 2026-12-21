"""Exercise startup with no installed packages and the managed shutdown pipe."""
import json,socket,subprocess,sys,time,urllib.request,urllib.error
from pathlib import Path
origin='http://127.0.0.1:8746'
def post(route,body):
    req=urllib.request.Request('http://127.0.0.1:8748/'+route,data=body.encode(),headers={'Origin':origin,'Content-Type':'text/plain'})
    with urllib.request.urlopen(req,timeout=5) as res:return json.load(res)

def wait_status(seconds=50):
    start=time.monotonic()
    while time.monotonic()-start<seconds:
        try:return post('status','status')
        except urllib.error.URLError:time.sleep(.15)
    raise TimeoutError('Map service unavailable')

if __name__=='__main__':
    with socket.socket() as probe:
        if probe.connect_ex(('127.0.0.1',8748))==0:
            raise SystemExit('Port 8748 is already in use. Run this standalone test with the app stopped.')
    start=time.monotonic()
    proc=subprocess.Popen([sys.executable,'-S',str(Path(__file__).with_name('city_agent.py')),'--managed'],stdin=subprocess.PIPE)
    try:
        state=wait_status()
        assert proc.poll() is None
        print('Listener ready in',round(time.monotonic()-start,2),'s',state,flush=True)
        assert post('world','{"term":"Melbourne"}')['places'][0]['country']=='AU'
        assert post('india','{"term":"Vizag"}')['places'][0]['name']=='Visakhapatnam'
        assert post('map-labels','{"bounds":[80,16,81,17]}')['labels'][0][0]=='Vijayawada'
        assert post('status','status')['agents']=='unavailable'
        try:post('openai','Tokyo')
        except urllib.error.HTTPError as e:assert e.code==503
        else:raise AssertionError()
    finally:
        proc.stdin.close()
        proc.wait(timeout=15)
    assert proc.returncode==0
    print('PASS SDK-free maps, explicit AI failure and clean managed shutdown')
