"""Start only the private Build4Real development cluster. No existing DB is touched."""
import os,secrets,subprocess,sys
from pathlib import Path
from urllib.parse import quote
from db_migrations import apply_migrations
base=Path(os.environ.get("LOCALAPPDATA",Path.home()))/"Build4Real"/"dev-db"
port="55476"

def write_secret(path,value):
 # Windows creates files with the user's inherited ACL; POSIX uses owner-only mode.
 flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL
 fd=os.open(path,flags,0o600)
 with os.fdopen(fd,'w',encoding='utf-8') as out:out.write(value)

def ensure():
 base.mkdir(mode=0o700,parents=True,exist_ok=True)
 if os.name!='nt':os.chmod(base,0o700)
 data=base/'data'
 pw=base/'local-password'
 if not data.exists():
  if not pw.exists():
   try:write_secret(pw,secrets.token_urlsafe(32))
   except FileExistsError:pass
  subprocess.run(['initdb','-D',str(data),'-U','b4r_local','-A','scram-sha-256','--pwfile='+str(pw),'-E','UTF8','--locale=C'],check=True)
 if subprocess.run(['pg_ctl','-D',str(data),'status'],stdout=subprocess.DEVNULL).returncode:
  subprocess.run(['pg_ctl','-D',str(data),'-o','-h 127.0.0.1 -p '+port+(' -c shared_buffers=24MB -c max_connections=32 -c work_mem=2MB -c unix_socket_directories='+str(base) if os.getenv('B4R_RENDER')=='1' else ''),'-l',str(base/'dev.log'),'-w','start'],check=True)
 return configure(pw)

def configure(pw):
 # Credentials stay in child process environment, outside argv and output.
 role_passwords={}
 for role in ('b4r_app','b4r_review','b4r_feed'):
  secret=base/(role+'-password')
  if not secret.exists():
   try:write_secret(secret,secrets.token_urlsafe(32))
   except FileExistsError:pass
  role_passwords[role.upper()+'_DB_PASSWORD']=secret.read_text().strip()
 database_env={
  'PGHOST':'127.0.0.1','PGPORT':port,'PGUSER':'b4r_local',
  'PGPASSWORD':pw.read_text().strip(),'PGDATABASE':'postgres','PGSSLMODE':'disable',
  'PGCLIENTENCODING':'UTF8',
 }
 apply_migrations(database_env,role_passwords)
 return 'postgres://b4r_app:'+quote(role_passwords['B4R_APP_DB_PASSWORD'],safe='')+'@127.0.0.1:'+port+'/postgres'

if __name__=='__main__':
 if 'stop' in sys.argv:subprocess.run(['pg_ctl','-D',str(base/'data'),'-w','stop'],check=True)
 else:ensure()
