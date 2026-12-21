"""Exercise catalog updates in an uncommitted, synthetic PostgreSQL transaction."""
import os
import subprocess
from devdb import base, port


sql = """
BEGIN;
SET LOCAL statement_timeout='4s';
DO $$
DECLARE
    who uuid;
    offering uuid;
    sample text := 'test-'||gen_random_uuid()::text;
    source text := 'https://example.org/jobs/test';
    title text := 'Example · Developer · Test';
BEGIN
    IF has_table_privilege('b4r_feed','people','SELECT,UPDATE,INSERT,DELETE')
       OR has_table_privilege('b4r_feed','agent_preferences','SELECT,UPDATE,INSERT,DELETE')
       OR has_table_privilege('b4r_feed','referral_notes','SELECT,UPDATE,INSERT,DELETE')
       OR has_column_privilege('b4r_app','referral_reports','detail','SELECT,UPDATE')
       OR has_column_privilege('b4r_app','referral_reports','state','INSERT,UPDATE')
       OR has_column_privilege('b4r_review','referral_reports','reporter','SELECT')
       OR has_column_privilege('b4r_review','referral_reports','subject','SELECT')
       OR has_column_privilege('b4r_review','referral_notes','body','SELECT')
       OR NOT has_column_privilege('b4r_review','referral_reports','detail','SELECT')
       OR has_table_privilege('b4r_app','referral_catalog','UPDATE,INSERT,DELETE')
       OR has_table_privilege('b4r_review','referral_catalog','UPDATE,INSERT,DELETE')
       THEN RAISE EXCEPTION 'Unexpected privilege'; END IF;
    INSERT INTO people(alias,session_hash,notice)
        VALUES('Test',sha256(convert_to(sample,'UTF8')),'demo-v2') RETURNING id INTO who;
    INSERT INTO referral_catalog(key,job,url,skills,checked,valid_until)
        VALUES(sample,title,source,ARRAY['Python'],now()-interval '1 hour',now()+interval '2 hours');
    INSERT INTO referral_offers(provider,job,skill,minimum,listing_key,listing_url)
        VALUES(who,title,'Python',1,sample,source) RETURNING id INTO offering;
    IF NOT (SELECT available FROM referral_inventory WHERE id=offering)
       THEN RAISE EXCEPTION 'Valid offer not visible'; END IF;
    UPDATE referral_catalog SET valid_until=now() WHERE key=sample;
    IF (SELECT available FROM referral_inventory WHERE id=offering)
       THEN RAISE EXCEPTION 'Expired offer visible'; END IF;
    UPDATE referral_catalog SET valid_until=now()+interval '1 hour',skills=ARRAY['Rust'] WHERE key=sample;
    IF (SELECT available FROM referral_inventory WHERE id=offering)
       THEN RAISE EXCEPTION 'Skill changed'; END IF;
    UPDATE referral_catalog SET skills=ARRAY['Python'],min_years=2 WHERE key=sample;
    IF (SELECT available FROM referral_inventory WHERE id=offering)
       THEN RAISE EXCEPTION 'Minimum increased'; END IF;
    UPDATE referral_catalog SET min_years=1,url='https://example.org/other' WHERE key=sample;
    IF (SELECT available FROM referral_inventory WHERE id=offering)
       THEN RAISE EXCEPTION 'Source changed'; END IF;
    DELETE FROM referral_catalog WHERE key=sample;
    IF NOT EXISTS(SELECT 1 FROM referral_inventory WHERE id=offering AND NOT available)
       THEN RAISE EXCEPTION 'Removed listing incorrectly handled'; END IF;
END $$;
ROLLBACK;
"""
subprocess.run(['psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
                '-U','b4r_local','-d','postgres'],input=sql.encode(),timeout=10,check=True,
               env=dict(os.environ,PGCLIENTENCODING='UTF8',PGPASSWORD=(base/'local-password').read_text().strip()))
print('PASS feed permissions, expiry, changed skill, raised minimum, URL replacement and withdrawal (rolled back)')
