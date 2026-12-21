"""Loopback-only map intent service. No private workspace access."""
import asyncio,json,threading,os,sys
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from india import lookup
from world import lookup_world,map_labels
from sync_jobs import refresh
from sync_events import sync_events
from feed_monitor import monitor

runtime=None
phase='starting'
cloud_slots=threading.BoundedSemaphore(4)
local_slots=threading.BoundedSemaphore(4)

class MapServer(ThreadingHTTPServer):
    """Bound socket workers before creating threads, including slow uploads."""
    request_queue_size=32
    def __init__(self,address,handler,limit=32):
        self.workers=threading.BoundedSemaphore(limit)
        super().__init__(address,handler)
    def process_request(self,request,client_address):
        if not self.workers.acquire(blocking=False):
            try:
                request.settimeout(.2)
                request.sendall(b'HTTP/1.0 503 Service Unavailable\r\nRetry-After: 2\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
            except OSError:pass
            finally:self.shutdown_request(request)
            return
        try:super().process_request(request,client_address)
        except BaseException:
            self.workers.release()
            raise
    def process_request_thread(self,request,client_address):
        try:super().process_request_thread(request,client_address)
        finally:self.workers.release()

def warm_agents():
    global runtime,phase
    try:
        import agent_runtime
        runtime=agent_runtime
        phase='ready'
    except Exception as error:
        phase='unavailable'
        print('Optional agents unavailable:',type(error).__name__,flush=True)

def status():
    configured={}
    for name in ('openai','gemini'):
        configured[name]=False
        if runtime:
            try:
                from map_planner import credential
                configured[name]=bool(credential(name))
            except (OSError,RuntimeError,KeyError,UnicodeError):pass
    return dict(agents=phase,configured=configured)

origin='http://127.0.0.1:8746'
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(4)
    def do_POST(self):
        if (self.headers.get('Origin')!=origin or self.headers.get('Host')!='127.0.0.1:8748'
            or self.path not in ('/plan','/openai','/gemini','/scout','/india','/navigate','/world','/jobs','/events','/event-search','/project-search','/shortlist','/feeds','/local-shortlist','/map-labels','/status') or self.headers.get_content_type()!='text/plain'):
            return self.send_error(403)
        try:
            if self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length',[]))!=1:
                raise ValueError()
            size=int(self.headers['Content-Length'])
            if not 0<size<=640:raise ValueError()
            body=self.rfile.read(size)
            if len(body)!=size:raise ValueError()
            q=body.decode()
            if self.path=='/map-labels':
                output=map_labels(json.loads(q))
            elif self.path=='/status':
                if q!='status':raise ValueError()
                output=status()
            elif self.path=='/feeds':
                output=monitor.command(q)
            elif self.path=='/events':
                if q!='refresh':raise ValueError()
                output=sync_events()
            elif self.path=='/jobs':
                if q!='refresh':raise ValueError()
                output=refresh()
            elif self.path=='/world':
                output=lookup_world(json.loads(q))
            elif self.path=='/india':
                output=lookup(json.loads(q))
            else:
                slots=local_slots if self.path in ('/plan','/local-shortlist') else cloud_slots
                if runtime is None:raise RuntimeError()
                if slots.acquire(blocking=False):
                    try:output=asyncio.run(runtime.dispatch(self.path,q))
                    finally:slots.release()
                else:
                    return self.reply(429,{'error':'Search capacity reached. Try again shortly.'})
            code=200
        except ValueError:
            output={'error':'Include one supported city in your request.' if self.path=='/plan' else 'Check the selected filters and try again.'}
            code=400
        except Exception:
            output={'error':'Provider unavailable or local limit reached. Try local search.'}
            code=503
        self.reply(code,output)
    def reply(self,code,output):
        self.send_response(code)
        if code==429:self.send_header('Retry-After','2')
        self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        try:
            self.end_headers()
            self.wfile.write(json.dumps(output).encode())
        except (ConnectionError,TimeoutError):
            # An aborted typeahead request no longer has a reader.
            return

def watch_parent(server):
    # The launcher owns the only writer. A closed pipe also handles parent crashes.
    try:os.read(0,1)
    except OSError:pass
    server.shutdown()

def serve():
    with MapServer(('127.0.0.1',8748),Handler) as server:
        print('Map service listening on 127.0.0.1:8748',flush=True)
        if '--managed' in sys.argv:
            threading.Thread(target=watch_parent,args=(server,),daemon=True).start()
        threading.Thread(target=warm_agents,daemon=True).start()
        server.serve_forever(poll_interval=.25)

if __name__=='__main__':serve()
