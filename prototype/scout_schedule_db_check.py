"""Run the actual worker statement on disposable records, then roll everything back."""
import os
from pathlib import Path
import subprocess
from devdb import base,port

scan=Path(__file__).with_name('server').joinpath('src','run-scout.sql').read_text(encoding='utf8')
setup="""
BEGIN;
SET LOCAL statement_timeout='8s';
DO $test$
DECLARE
    person uuid;
    peer uuid;
    source text:='schedule-fixture-'||gen_random_uuid()::text;
    url text:='https://example.org/fixture';
    listing text:='Test company · Example role · Example city';
    target text;
BEGIN
    IF has_table_privilege('b4r_app','scout_job_pool','SELECT')
    THEN RAISE EXCEPTION 'Worker pool should be accessible through filtered candidates only'; END IF;
    FOREACH target IN ARRAY ARRAY['scout_schedules','scout_hits','scout_candidates','active_scouts','skill_projects','agent_capabilities']
    LOOP
        IF has_table_privilege('b4r_feed',target,'SELECT,UPDATE,DELETE,INSERT')
          OR has_table_privilege('b4r_review',target,'SELECT,UPDATE,DELETE,INSERT')
        THEN RAISE EXCEPTION 'Unexpected permission on %',target; END IF;
    END LOOP;
    IF has_column_privilege('b4r_app','scout_hits','owner_id','UPDATE')
       OR has_column_privilege('b4r_app','scout_hits','item','UPDATE')
       OR has_column_privilege('b4r_app','scout_schedules','owner_id','UPDATE')
       OR has_column_privilege('b4r_app','skill_projects','project','UPDATE')
       OR has_column_privilege('b4r_app','skill_projects','evidence','UPDATE')
       OR has_column_privilege('b4r_app','skill_projects','owner_id','UPDATE')
       OR has_column_privilege('b4r_app','referral_threads','skill_record','UPDATE')
    THEN RAISE EXCEPTION 'Unexpected write permission'; END IF;
    INSERT INTO people(alias,session_hash,notice) VALUES
        ('Example A',sha256(convert_to(source,'UTF8')),'demo-v2') RETURNING id INTO person;
    INSERT INTO people(alias,session_hash,notice) VALUES
        ('Example B',sha256(convert_to(source||'-b','UTF8')),'demo-v2') RETURNING id INTO peer;
    PERFORM set_config('local.fixture',source,true);
    PERFORM set_config('local.member',person::text,true);
    PERFORM set_config('local.provider',peer::text,true);
    INSERT INTO agent_preferences(owner_id,skill,years,interest,project,evidence)
        VALUES(person,'ExampleSkill',2,'Example role','No public project','{"testing":"Do not disclose"}');
    INSERT INTO skill_projects(owner_id,skill,years,project,source)
        VALUES(person,'SecondSkill',3,'Private second project','project');
    INSERT INTO referral_catalog(key,job,url,skills,checked,valid_until,min_years,max_years)
        VALUES(source,listing,url,ARRAY['ExampleSkill','SecondSkill'],now()-interval '2 hours',now()+interval '1 day',1,3);
    INSERT INTO referral_offers(provider,job,skill,minimum,listing_key,listing_url)
        VALUES(peer,listing,'ExampleSkill',1,source,url);
    INSERT INTO scout_schedules(owner_id,tool,hours,city)
        VALUES(person,'jobs',6,'Example city'),(person,'referrals',24,'Example city');
END $test$;
SAVEPOINT note_fixture;
INSERT INTO referral_offers(provider,job,skill,minimum,topic)
 VALUES(current_setting('local.provider')::uuid,'Synthetic opening','SecondSkill',1,'testing');
INSERT INTO referral_threads(offer,seeker,skill_record)
 SELECT o.id,s.owner_id,s.id FROM referral_offers o CROSS JOIN skill_projects s
 WHERE o.provider=current_setting('local.provider')::uuid AND o.skill='SecondSkill'
 AND s.owner_id=current_setting('local.member')::uuid;
SET LOCAL ROLE b4r_app;
DO $test$
DECLARE
 who uuid:=current_setting('local.member')::uuid;
 rec text;
 request_id text;
BEGIN
 IF has_function_privilege('b4r_feed','append_screening_note(uuid,text,text,text,text)','execute')
 OR has_function_privilege('b4r_review','append_screening_note(uuid,text,text,text,text)','execute')
 THEN RAISE EXCEPTION 'Unexpected note function permission'; END IF;
 SELECT skill_record::text,id::text INTO STRICT rec,request_id FROM referral_threads WHERE seeker=who;
 IF append_screening_note(who,rec,request_id,'ownership','Wrong topic')
 THEN RAISE EXCEPTION 'Wrong topic'; END IF;
 IF NOT append_screening_note(who,rec,request_id,'testing','Exact words')
 THEN RAISE EXCEPTION 'Missing append'; END IF;
 IF append_screening_note(who,rec,request_id,'testing','Replacement')
 THEN RAISE EXCEPTION 'Overwrite accepted'; END IF;
 IF NOT EXISTS(SELECT FROM skill_projects WHERE owner_id=who AND evidence->>'testing'='Exact words')
 OR EXISTS(SELECT FROM referral_threads WHERE seeker=who AND decision IS NOT NULL)
 THEN RAISE EXCEPTION 'Unexpected disclosure or missing words'; END IF;
END $test$;
ROLLBACK TO note_fixture;
SET LOCAL ROLE b4r_app;
"""
once="""
EXECUTE scheduled(current_setting('local.member'),'jobs');
EXECUTE scheduled(current_setting('local.member'),'referrals');
"""
advance="""
UPDATE scout_schedules SET next_at=now()-interval '3 days 11 minutes'
WHERE owner_id=current_setting('local.member')::uuid;
"""
checks="""
DO $test$
DECLARE
    member uuid:=current_setting('local.member')::uuid;
BEGIN
    IF (SELECT count(*) FROM scout_hits WHERE owner_id=member)<>2 OR EXISTS(
        SELECT 1 FROM scout_schedules WHERE owner_id=member
          AND (jsonb_array_length(runs)<>8 OR runs->0->>'added'<>'0' OR runs->0->>'matched'<>'1'
             OR runs->0->>'indexed'<>'1' OR runs->0->>'newest' IS NULL
             OR next_at<=now() OR next_at>now()+make_interval(hours=>hours)))
    THEN RAISE EXCEPTION 'Run history, catch-up or deduplication failure'; END IF;
    IF EXISTS(SELECT 1 FROM referral_threads WHERE seeker=member)
    THEN RAISE EXCEPTION 'A check made an introduction'; END IF;
END $test$;
UPDATE scout_hits SET seen=true WHERE owner_id=current_setting('local.member')::uuid AND tool='jobs';
RESET ROLE;
UPDATE referral_catalog SET valid_until=now() WHERE key=current_setting('local.fixture');
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM scout_candidates WHERE owner_id=current_setting('local.member')::uuid)
    THEN RAISE EXCEPTION 'Expired matches still visible'; END IF;
END $test$;
SET LOCAL ROLE b4r_app;
"""
recovery="""
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM scout_schedules WHERE owner_id=current_setting('local.member')::uuid
              AND (runs->0->>'indexed'<>'0' OR runs->0->>'newest' IS NOT NULL))
    THEN RAISE EXCEPTION 'Missing inventory not marked'; END IF;
END $test$;
RESET ROLE;
UPDATE referral_catalog SET valid_until=now()+interval '2 hours' WHERE key=current_setting('local.fixture');
SET LOCAL ROLE b4r_app;
"""
restricted="""
DO $test$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM scout_hits WHERE owner_id=current_setting('local.member')::uuid
              AND seen AND tool='jobs')
      OR EXISTS(SELECT 1 FROM scout_schedules WHERE owner_id=current_setting('local.member')::uuid
              AND tool='jobs' AND runs->0->>'added'<>'0')
    THEN RAISE EXCEPTION 'Duplicate alert after recovery'; END IF;
END $test$;
RESET ROLE;
UPDATE people SET referral_hold=true WHERE id=current_setting('local.provider')::uuid;
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM scout_candidates WHERE owner_id=current_setting('local.member')::uuid AND tool='referrals')
    THEN RAISE EXCEPTION 'Held provider still visible'; END IF;
END $test$;
UPDATE referral_catalog SET min_years=3 WHERE key=current_setting('local.fixture');
SET LOCAL ROLE b4r_app;
"""
finish="""
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM scout_hits WHERE owner_id=current_setting('local.member')::uuid AND NOT seen)
    THEN RAISE EXCEPTION 'Ineligible unread receipts were not removed'; END IF;
END $test$;
RESET ROLE;
UPDATE people SET joined=now()-interval '8 days' WHERE id=current_setting('local.member')::uuid;
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM active_scouts WHERE owner_id=current_setting('local.member')::uuid)
    THEN RAISE EXCEPTION 'Expired member running'; END IF;
END $test$;
DELETE FROM people WHERE id=current_setting('local.member')::uuid;
DO $test$
BEGIN
    IF EXISTS(SELECT 1 FROM scout_schedules WHERE owner_id=current_setting('local.member')::uuid)
      OR EXISTS(SELECT 1 FROM scout_hits WHERE owner_id=current_setting('local.member')::uuid)
    THEN RAISE EXCEPTION 'Orphan schedule'; END IF;
END $test$;
ROLLBACK;
"""
sql=(setup+'PREPARE scheduled(text,text) AS '+scan+once+once+(advance+once)*10+
     checks+advance+once+recovery+advance+once+restricted+advance+once+finish)
subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
                '-U','b4r_local','-d','postgres'],input=sql.encode(),timeout=30,check=True,
               env=dict(os.environ,PGCLIENTENCODING='UTF8',PGPASSWORD=(base/'local-password').read_text().strip()))
print('PASS worker SQL, permission boundaries, bounded histories, rechecks, expiry, provider hold and account deletion (rolled back)')
