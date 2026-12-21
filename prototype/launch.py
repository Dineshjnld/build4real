from serve import Handler,ThreadingHTTPServer
from pathlib import Path
import subprocess,sys,time
exe=Path('partner/target/debug/fieldstation'+('.exe' if sys.platform=='win32' else ''))
if not exe.exists():raise SystemExit('Build the partner first with cargo build --locked --manifest-path partner/Cargo.toml')
with ThreadingHTTPServer(('127.0.0.1',8746),Handler) as server:
 with subprocess.Popen([str(exe)]) as station:
  try:
   time.sleep(.35)
   if station.poll() is not None:raise SystemExit('Partner failed to start')
   print('Open http://127.0.0.1:8746/',flush=True)
   server.serve_forever()
  except KeyboardInterrupt:pass
  finally:station.terminate()
