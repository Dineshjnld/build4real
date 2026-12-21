"""Exercise the real database grants without changing any user records."""
import os,subprocess
from devdb import base,port

def execute(role,sql,denied=False):
    env=dict(os.environ,PGPASSWORD=(base/(role+'-password')).read_text().strip())
    r=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose',
        '-h','127.0.0.1','-p',port,'-U',role,'-d','postgres','-c','BEGIN; '+sql+'; ROLLBACK;'],
        env=env,capture_output=True,text=True)
    if denied:assert r.returncode and '42501' in r.stderr,(role,sql,r.stderr[:100])
    else:assert r.returncode==0,(role,sql,r.stderr[:100])
    return r.stdout.strip()

app='b4r_app'
review='b4r_review'
for role in (app,review):
    assert execute(role,"SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication) FROM pg_roles WHERE rolname=current_user")=='t'
    execute(role,'CREATE TABLE public.synthetic_grant_test(id int)',True)
    execute(role,"UPDATE people SET joined=now() WHERE false",True)
for table in ('startups','opportunities'):
    execute(app,f"UPDATE {table} SET state='approved' WHERE false",True)
    execute(app,f"INSERT INTO {table}(state) SELECT 'approved' WHERE false",True)
    execute(app,f"UPDATE {table} SET reviewed=now() WHERE false",True)
    execute(review,f"UPDATE {table} SET state='approved', reviewed=now() WHERE false")
    execute(review,f"DELETE FROM {table} WHERE false",True)
for table in ('people','projects','updates','requests','receipts'):
    execute(review,f'SELECT * FROM {table} LIMIT 0',True)
execute(review,'SELECT expire_demo_batch()',True)
execute(app,'SET ROLE b4r_review',True)
execute(app,'SELECT expire_demo_batch()')
print('PASS actual role boundaries for workspace, review, schema and cleanup')
