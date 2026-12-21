"""Exercise admission control on a temporary loopback port with no provider."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from threading import Event,Thread,Barrier
from unittest.mock import patch
import city_agent as api

release=Event()
full=Barrier(5,timeout=8)
class Runtime:
    @staticmethod
    async def dispatch(path,q):
        if q=='delay':
            full.wait()
            assert release.wait(10)
        if q=='fail':raise RuntimeError()
        return {'city':'Hyderabad'}

def call(path,q='ok'):
    client=HTTPConnection(*server.server_address,timeout=15)
    try:
        client.request('POST',path,q,{'Origin':api.origin,'Host':'127.0.0.1:8748','Content-Type':'text/plain'})
        response=client.getresponse()
        response.read()
        return response.status,response.getheader('Retry-After')
    finally:client.close()

with patch.object(api,'runtime',Runtime),api.MapServer(('127.0.0.1',0),api.Handler,limit=6) as server:
    thread=Thread(target=server.serve_forever,daemon=True)
    thread.start()
    try:
        with ThreadPoolExecutor(4) as pool:
            try:
                tasks=[pool.submit(call,'/shortlist','delay') for _ in range(4)]
                full.wait()
                assert call('/scout')==(429,'2')
                for path in ('/plan','/local-shortlist'):
                    assert call(path)[0]==200
                assert call('/status','status')[0]==200
                assert call('/plan','fail')[0]==503
            finally:release.set()
            assert all(t.result()[0]==200 for t in tasks)
        assert call('/shortlist')[0]==200
        assert call('/plan','x'*641)[0]==400
        for _ in range(6):assert server.workers.acquire(timeout=3)
        try:
            sock=HTTPConnection(*server.server_address,timeout=3)
            sock.connect()
            assert b'503 Service Unavailable' in sock.sock.recv(256)
            sock.close()
        finally:
            for _ in range(6):server.workers.release()
        assert call('/plan')[0]==200
    finally:
        server.shutdown()
        thread.join(3)
print('PASS isolated agent pools, overload response, connection limit and worker recovery')
