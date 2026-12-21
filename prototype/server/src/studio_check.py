"""Run the local Studio API smoke test or --serve PORT alongside the regular app."""
from pathlib import Path
from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.error import HTTPError, URLError
import json, sys, os, subprocess, time, uuid

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root))
import devdb

def run():
    serve = sys.argv[1:2] == ['--serve']
    port = int(sys.argv[2]) if serve else 8757
    url = 'http://127.0.0.1:' + str(port)
    env = {k:v for k,v in os.environ.items() if k.upper() in {'LOCALAPPDATA','SYSTEMROOT','USERPROFILE','TEMP','TMP','PATH','WINDIR'}}
    target = Path(os.environ.get('CARGO_TARGET_DIR',root/'server'/'target'))
    exe = target/'debug'/'build4real.exe'
    if not exe.is_file():
        raise RuntimeError('Build the server in CARGO_TARGET_DIR first')
    env.update(B4R_PORT=str(port),B4R_DB=devdb.ensure())
    process = subprocess.Popen([str(exe)],cwd=root,env=env)
    def req(session, payload=None, path='/api/studio', status=200, origin=url):
        request = Request(url+path, None if payload is None else json.dumps(payload).encode(), {'Origin':origin,'Content-Type':'application/json'})
        try:
            response = session.open(request, timeout=6)
        except HTTPError as e:
            assert e.code == status,(e.code,status)
            return
        assert status==response.status
        return json.loads(response.read())
    profiles = []
    try:
        for _ in range(50):
            if process.poll() is not None: raise RuntimeError('Server exited')
            try:
                req(build_opener(),status=401)
                break
            except URLError:
                time.sleep(.2)
        else: raise RuntimeError('No response')
        if serve:
            print(url,flush=True)
            process.wait()
            return
        for _ in range(2):
            client = build_opener(HTTPCookieProcessor())
            req(client,dict(op='start',alias='Studio'+uuid.uuid4().hex[:8],adult=True,consent=True),'/api/workspace')
            profiles.append(client)
        a,b = profiles
        doc = dict(version=1,history=[dict(name='Test',nodes=[dict(id=1,type='roles',name='Jobs',x=0,y=12,inputs=[],query='')])])
        req(a,doc,status=403,origin='https://example.com')
        req(a,{**doc,'apiKey':'fake'},status=400)
        assert req(a) is None
        assert req(a,doc)==doc and req(a)==doc
        assert req(b) is None
        req(a,dict(version=1,history=[]))
        assert req(a)['history']==[]
        print('PASS studio session, origin, rejection, read/write, isolation, update')
    finally:
        try:
            for user in profiles:
                req(user,dict(op='delete',confirm=True),'/api/workspace')
        finally:
            process.terminate()
            process.wait()

if __name__=='__main__':
    run()
