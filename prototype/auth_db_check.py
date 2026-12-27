"""Reapply the actual session import to rolled-back, synthetic PostgreSQL fixtures."""
import os
from pathlib import Path
import subprocess
from devdb import base,port

schema=(Path(__file__).parent/'server/migrations/0001_initial_schema.sql').read_text(encoding='utf8')
migration=schema[schema.index('INSERT INTO account_sessions(owner_id,session_hash,device,issued,expires)'):schema.index('ALTER TABLE people ALTER COLUMN session_migrated')]
sql="""
BEGIN;
SET LOCAL statement_timeout='5s';
SET LOCAL lock_timeout='2s';
CREATE TEMP TABLE fixtures (active uuid, expired uuid, other_id uuid);
INSERT INTO fixtures SELECT gen_random_uuid(),gen_random_uuid(),gen_random_uuid();
INSERT INTO people(id,alias,session_hash,session_migrated)
 SELECT active,'Test',sha256(uuid_send(active)),false FROM fixtures;
INSERT INTO people(id,alias,session_hash,joined,session_migrated)
 SELECT expired,'Expired test',sha256(uuid_send(expired)),now()-interval '8 days',false FROM fixtures;
INSERT INTO people(id,alias,session_hash)
 SELECT other_id,'New test',sha256(uuid_send(other_id)) FROM fixtures;
"""+migration+"""
DO $$
DECLARE
 a uuid; e uuid; b uuid; k uuid; r text; t text;
BEGIN
 SELECT active,expired,other_id INTO a,e,b FROM fixtures;
 IF (SELECT count(*) FROM account_sessions WHERE owner_id=a AND session_hash=sha256(uuid_send(a)))<>1
   OR EXISTS (SELECT FROM account_sessions WHERE owner_id IN (e,b))
   OR EXISTS (SELECT FROM people WHERE id IN (a,e,b) AND NOT session_migrated)
 THEN RAISE EXCEPTION 'Existing and expired sessions migrated incorrectly'; END IF;
 FOREACH r IN ARRAY ARRAY['b4r_feed','b4r_review'] LOOP
   FOREACH t IN ARRAY ARRAY['account_sessions','account_passkeys'] LOOP
    IF has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE') OR has_table_privilege(r,t,'DELETE')
    THEN RAISE EXCEPTION 'Unexpected account permissions'; END IF;
   END LOOP;
 END LOOP;
 IF has_any_column_privilege('b4r_app','account_sessions','UPDATE') OR
    has_column_privilege('b4r_app','account_passkeys','owner_id','UPDATE') OR
    has_column_privilege('b4r_app','people','session_migrated','INSERT,UPDATE')
 THEN RAISE EXCEPTION 'Immutable session field is writable'; END IF;
 DELETE FROM account_sessions WHERE owner_id=a;
 INSERT INTO account_passkeys(owner_id,credential_id,passkey,label)
 VALUES(b,uuid_send(b),'{}','Test key') RETURNING id INTO k;
 BEGIN
  INSERT INTO account_sessions(owner_id,session_hash,key_id,device,expires)
   VALUES(a,uuid_send(gen_random_uuid()),k,'Test',now()+interval '1 hour');
  RAISE EXCEPTION 'Key from another account accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO account_sessions(owner_id,session_hash,key_id,device,expires)
   VALUES(b,uuid_send(gen_random_uuid()),k,'Test',now()+interval '1 hour');
 DELETE FROM account_passkeys WHERE id=k;
 IF EXISTS (SELECT FROM account_sessions WHERE owner_id=b)
 THEN RAISE EXCEPTION 'Session outlived its key'; END IF;
END $$;
"""+migration+"""
DO $$
BEGIN
 IF EXISTS (SELECT FROM account_sessions s,fixtures f WHERE s.owner_id IN (f.active,f.expired,f.other_id))
 THEN RAISE EXCEPTION 'Migration revived a revoked session'; END IF;
END $$;
ROLLBACK;
"""
env=dict(os.environ,PGPASSWORD=(base/'local-password').read_text().strip())
subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
    '-U','b4r_local','-d','postgres'],env=env,text=True,input=sql,check=True)
print('PASS one-time import, expired profiles, no session revival, owner-key isolation, cascades and role grants')
