"""Start local Rust services. No API key is passed to the browser."""
import os,sys,subprocess,time,shutil
from pathlib import Path
from devdb import ensure
from referral_catalog import update
os.chdir(Path(__file__).resolve().parent)
db=ensure()
catalog=update()
check_at=time.monotonic()+30
exe='.exe' if os.name=='nt' else ''
services=[]
agent=None
search=None
try:
 python=Path(os.environ.get("LOCALAPPDATA",Path.home()))/'Build4Real'/'agents-env'/'Scripts'/'python.exe'
 if not python.exists():python=Path(sys.executable)
 clean={k:v for k,v in os.environ.items() if k.upper() in {'LOCALAPPDATA','SYSTEMROOT','USERPROFILE','TEMP','TMP','PATH','WINDIR'}}
 def start_map():
  return subprocess.Popen([str(python),'city_agent.py','--managed'],stdin=subprocess.PIPE,env=clean)
 agent=start_map()
 for crate,name in [('partner','fieldstation'),('server','build4real')]:
  binary=Path(crate)/'target'/'debug'/(name+exe)
  if crate=='server' and '--release-server' in sys.argv:
   binary=Path(os.environ.get('CARGO_TARGET_DIR',Path(crate)/'target'))/'release'/(name+exe)
  env={k:v for k,v in os.environ.items() if k.upper() in {'LOCALAPPDATA','SYSTEMROOT','USERPROFILE','TEMP','TMP','PATH','WINDIR'}}
  if crate=='server':env['B4R_DB']=db
  services.append(subprocess.Popen([str(binary)],env=env))
 # The browser worker also supports installations without Node.
 node=shutil.which('node')
 if node:search=subprocess.Popen([node,'search-server.mjs','--managed'],stdin=subprocess.PIPE,env=clean)
 retries=0
 while all(p.poll() is None for p in services):
  if time.monotonic()>=check_at:
   try:catalog=update(catalog)
   except (OSError,RuntimeError,subprocess.TimeoutExpired):
    print('Referral index refresh failed. Retrying in 30 seconds.',flush=True)
   check_at=time.monotonic()+30
  if agent.poll() is not None and retries<3:
   agent.stdin.close()
   time.sleep(2**retries)
   retries+=1
   print('Restarting the local map service',retries,flush=True)
   agent=start_map()
  time.sleep(1)
 raise SystemExit('A service stopped unexpectedly')
except KeyboardInterrupt:pass
finally:
 if search is not None:
  search.stdin.close()
  try:search.wait(timeout=4)
  except subprocess.TimeoutExpired:
   search.terminate()
   search.wait()
 if agent is not None:
  agent.stdin.close()
  try:agent.wait(timeout=8)
  except subprocess.TimeoutExpired:
   agent.terminate()
   agent.wait()
 for p in services:
  if p.poll() is None:p.terminate()
  p.wait()
