"""Opt-in public feed checks for the lifetime of the loopback service."""
from datetime import datetime,timezone
import threading,time
from sync_jobs import refresh
from sync_events import sync_events

class FeedMonitor:
    def __init__(self, jobs=refresh, events=sync_events, interval=21600):
        self.tasks={'jobs':jobs,'events':events}
        self.interval=interval
        self.lock=threading.Condition()
        self.enabled=False
        self.running=False
        self.results={}
        self.due=0
        self.worker=None

    def command(self,command):
        if command not in ('status','enable','disable'):raise ValueError()
        with self.lock:
            if command!='status':
                self.enabled=command=='enable'
                if self.enabled and not self.worker:
                    self.worker=threading.Thread(target=self.run,daemon=True)
                    self.worker.start()
                self.lock.notify_all()
            pending=self.enabled and self.due<=time.monotonic()
            return dict(enabled=self.enabled,running=self.running or pending,results=self.results.copy(),
                        nextCheck=max(0,round(self.due-time.monotonic())) if self.enabled else None)

    def run(self):
        while True:
            with self.lock:
                while not self.enabled or time.monotonic()<self.due:
                    self.lock.wait(timeout=max(0,self.due-time.monotonic()) if self.enabled else None)
                self.running=True
            for name,task in self.tasks.items():
                with self.lock:
                    if not self.enabled:break
                try:
                    result=task()
                    failures=len(result.get('unavailable',[]))+sum(not b['available'] for b in result.get('boards',[]))
                    state='limited' if result.get('cached') else 'partial' if failures else 'ok'
                except Exception:state='failed'
                with self.lock:
                    self.results[name]=dict(state=state,attempt=datetime.now(timezone.utc).isoformat())
            with self.lock:
                self.running=False
                self.due=time.monotonic()+self.interval
                self.lock.notify_all()

from sync_employers import refresh as check_employers
monitor=FeedMonitor()
monitor.tasks['employers']=check_employers

