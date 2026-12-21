"""Start only the private Build4Real development cluster. No existing DB is touched."""
import os,secrets,subprocess,sys
from pathlib import Path
from urllib.parse import quote
base=Path(os.environ.get("LOCALAPPDATA",Path.home()))/"Build4Real"/"dev-db"
port="55476"
def ensure():
 base.mkdir(mode=0o700,parents=True,exist_ok=True)
 data=base/'data'
 pw=base/'local-password'
 if not data.exists():
  if not pw.exists():pw.write_text(secrets.token_urlsafe(32))
  subprocess.run(['initdb','-D',str(data),'-U','b4r_local','-A','scram-sha-256','--pwfile='+str(pw),'-E','UTF8','--locale=C'],check=True)
 if subprocess.run(['pg_ctl','-D',str(data),'status'],stdout=subprocess.DEVNULL).returncode:
  subprocess.run(['pg_ctl','-D',str(data),'-o','-h 127.0.0.1 -p '+port+(' -c shared_buffers=24MB -c max_connections=32 -c work_mem=2MB -c unix_socket_directories='+str(base) if os.getenv('B4R_RENDER')=='1' else ''),'-l',str(base/'dev.log'),'-w','start'],check=True)
 return configure(pw)

def configure(pw):
 # Credentials stay out of process arguments, source files and console output.
 src=Path(__file__).resolve().parent/'server'/'src'
 env=dict(os.environ,PGPASSWORD=pw.read_text().strip(),PGCLIENTENCODING='UTF8')
 setup=['BEGIN;', "SET LOCAL lock_timeout='10s';", "SET LOCAL search_path=public,pg_catalog;"]
 for role in ('b4r_app','b4r_review','b4r_feed'):
  secret=base/(role+'-password')
  if not secret.exists():
   with secret.open('x') as out:out.write(secrets.token_urlsafe(32))
  env[role.upper()]=secret.read_text().strip()
  setup.extend([f"SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='{role}') AS create_role "+r'\gset',
                r'\if :create_role', rf'\getenv secret {role.upper()}',
                f"CREATE ROLE {role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD :'secret';",
                r'\endif'])
 setup.extend([(src/'schema.sql').read_text(encoding='utf8'),(src/'permissions.sql').read_text(encoding='utf8'),'COMMIT;'])
 result=subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
    '-U','b4r_local','-d','postgres'],input='\n'.join(setup).encode(),env=env,capture_output=True)
 if result.returncode:
  raise RuntimeError('Private database setup failed. Check cluster access and schema permissions.')
 return 'postgres://b4r_app:'+quote(env['B4R_APP'],safe='')+'@127.0.0.1:'+port+'/postgres'

if __name__=='__main__':
 if 'stop' in sys.argv:subprocess.run(['pg_ctl','-D',str(base/'data'),'-w','stop'],check=True)
 else:ensure()
