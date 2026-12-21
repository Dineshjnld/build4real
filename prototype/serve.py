from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
class Handler(SimpleHTTPRequestHandler):
 extensions_map={'.js':'text/javascript','.mjs':'text/javascript'}
 def send_head(self):
  relative=Path(self.translate_path(self.path)).resolve().relative_to(Path.cwd())
  if relative.parts and relative.parts[0] not in ('runtime','assets') and str(relative) not in {
     'atlas.js','workspace.js','workspace.css','index.html','agent-manifest.json','app.js','board.js','build4real.network.json',
     'fit.js','fit.wasm','links.json','site-actions.js','station.js','style.css','COGNIZANT-LICENSE.txt'}:
   self.send_error(404)
   return None
  return super().send_head()
 def list_directory(self,path):
  self.send_error(404)
 def end_headers(self):
  if self.command in ('GET','HEAD') and self.path.split('?')[0] in ('/links.json','/agent-manifest.json','/build4real.network.json'):
   self.send_header('Access-Control-Allow-Origin','*')
  self.send_header('Referrer-Policy','no-referrer')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Cache-Control','no-store')
  super().end_headers()
if __name__=='__main__':
 ThreadingHTTPServer(('127.0.0.1',8746),Handler).serve_forever()
