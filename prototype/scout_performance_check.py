"""Benchmark the scheduler's real city selector on temporary tables only."""
import json
import os
import statistics
import sys
import subprocess
from pathlib import Path
from devdb import base,port

root=Path(__file__).resolve().parent
skill_realistic='--skills-realistic' in sys.argv
skill_mode='--skills' in sys.argv or skill_realistic
schema=(root/'server/migrations/0001_initial_schema.sql').read_text(encoding='utf8')
index=schema[schema.index('CREATE INDEX IF NOT EXISTS catalog_city_expiry'):].split(';',1)[0]+';'
pool=schema[schema.index('CREATE OR REPLACE VIEW scout_job_pool'):].split(';',1)[0]+';'
pool=pool.replace('CREATE OR REPLACE VIEW','CREATE TEMP VIEW')
psql_env=dict(os.environ,PGCLIENTENCODING='UTF8',PGPASSWORD=(base/'local-password').read_text().strip())
observed_skills=[]
observed_roles=0
if skill_realistic:
    observed=subprocess.run(['psql','-X','-qAt','-F','\t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
        '-U','b4r_local','-d','postgres'],input=(
        "SELECT 'roles'||chr(9)||count(*) FROM current_referral_roles; "
        "SELECT skill||chr(9)||count(*) FROM current_referral_roles c "
        "CROSS JOIN LATERAL unnest(c.skills) AS t(skill) GROUP BY skill ORDER BY count(*) DESC,skill LIMIT 3;"
    ).encode(),env=psql_env,capture_output=True,check=True,timeout=20).stdout.decode().splitlines()
    if observed:
        observed_roles=int(observed[0].split('\t')[1])
        observed_skills=[(row.split('\t')[0],int(row.split('\t')[1])) for row in observed[1:]]
    if not observed_roles or not observed_skills:
        raise SystemExit('No current public referral catalog roles are available for the representative skills benchmark.')
if skill_realistic:
    fixture_insert="""WITH observed AS MATERIALIZED (
 SELECT row_number() OVER(ORDER BY key) AS n,count(*) OVER() AS total,skills
 FROM public.current_referral_roles
)
INSERT INTO referral_catalog(key,job,url,skills,checked,valid_until,min_years,max_years)
SELECT i::text,'Employer '||i||' · Developer · City '||(i%200),
 'https://example.org/'||i,o.skills,now()-interval '1 hour',
 CASE WHEN i%7=0 THEN now()-interval '1 minute' ELSE now()+interval '1 day' END,0,5
FROM generate_series(1,50000) AS rows(i)
JOIN observed o ON o.n=((i-1)%o.total)+1;"""
else:
    fixture_insert="""INSERT INTO referral_catalog(key,job,url,skills,checked,valid_until,min_years,max_years)
SELECT i::text,'Employer '||i||' · Developer · City '||(i%200),
 'https://example.org/'||i,ARRAY['SQL','Python'],now()-interval '1 hour',
 CASE WHEN i%7=0 THEN now()-interval '1 minute' ELSE now()+interval '1 day' END,0,5
 FROM generate_series(1,50000) AS rows(i);"""
sql=f"""
BEGIN;
SET LOCAL statement_timeout = '20s';
SET LOCAL jit = off;
CREATE TEMP TABLE referral_catalog (LIKE public.referral_catalog INCLUDING DEFAULTS);
{fixture_insert}
CREATE TEMP VIEW current_referral_roles AS SELECT * FROM pg_temp.referral_catalog
 WHERE checked<=now() AND valid_until>now();
CREATE TEMP TABLE chosen(cities text[] NOT NULL);
-- All fixture jobs include this skill. Keep the city-only comparison intact.
CREATE TEMP VIEW agent_capabilities AS SELECT 1 AS owner_id,true AS enabled,'SQL'::text AS skill;
CREATE TEMP VIEW active_scouts AS
 SELECT 'jobs'::text AS tool,'example'::text AS interest,1 AS owner_id,cities FROM chosen;
INSERT INTO chosen VALUES (ARRAY['City 12','City 63','City 101']);
ANALYZE chosen;
ANALYZE referral_catalog;
"""+index+schema[schema.index('CREATE INDEX IF NOT EXISTS catalog_skill_overlap'):].split(';',1)[0]+';'+pool
old="""SELECT c.key FROM chosen d JOIN pg_temp.current_referral_roles c
 ON cardinality(d.cities)=0 OR split_part(c.job,' · ',3)=ANY(d.cities)"""
new="""SELECT c.key FROM pg_temp.scout_job_pool c"""
worker=(root/'server/src/run-scout.sql').read_text(encoding='utf8')
inventory=worker.split('inventory AS MATERIALIZED (',1)[1].split('), found AS MATERIALIZED',1)[0]
due="WITH due AS MATERIALIZED (SELECT coalesce(cities[1],'') AS city,cities FROM chosen), "
prior_total=due+"""inventory AS MATERIALIZED (
 SELECT split_part(c.job,' · ',3) AS city,c.checked FROM current_referral_roles c
 JOIN due d ON d.city='' OR split_part(c.job,' · ',3)=ANY(d.cities))
 SELECT (SELECT count(*) FROM inventory),(SELECT max(checked) FROM inventory),
 ARRAY(SELECT (SELECT count(*) FROM inventory WHERE city=place) FROM due,unnest(cities) AS t(place))"""
grouped_total=due+'inventory AS MATERIALIZED ('+inventory+""")
 SELECT (SELECT sum(indexed) FROM inventory),(SELECT max(newest) FROM inventory),
 ARRAY(SELECT coalesce(i.indexed,0) FROM due CROSS JOIN unnest(cities) WITH ORDINALITY AS t(place,n)
 LEFT JOIN inventory i ON i.city=place ORDER BY n)"""
cases={'three cities':"ARRAY['City 12','City 63','City 101']",'all cities':"'{}'::text[]",
       'one city':"ARRAY['City 5']",'empty result':"ARRAY['Nowhere']",'five cities':"ARRAY['City 2','City 11','City 78','City 90','City 198']"}
if skill_mode:
    sql+="""
    CREATE TEMP TABLE qualifications(skill text,years integer,enabled boolean,owner_id integer);
    CREATE OR REPLACE TEMP VIEW agent_capabilities AS SELECT owner_id,enabled,skill,years FROM qualifications;
    UPDATE referral_catalog SET min_years=CASE WHEN key::int%4=0 THEN 3 ELSE 0 END;
    DO $$ BEGIN PERFORM gin_clean_pending_list('pg_temp.catalog_skill_overlap'::regclass); END $$;
    ANALYZE referral_catalog;
    UPDATE chosen SET cities='{}';
    """
    if skill_realistic:
        cases={f"{skill} ({count}/{observed_roles} roles)":f"('{skill.replace(chr(39),chr(39)*2)}',4,true,1)"
               for skill,count in observed_skills}
        overlap=','.join(f"('{skill.replace(chr(39),chr(39)*2)}',4,true,1)" for skill,_ in observed_skills)
        cases['observed skills combined']=overlap
        first=observed_skills[0][0].replace(chr(39),chr(39)*2)
        cases['top skill disabled']=f"('{first}',4,false,1)"
    else:
        sql=sql.replace("UPDATE referral_catalog SET min_years=CASE WHEN key::int%4=0 THEN 3 ELSE 0 END;",
            "UPDATE referral_catalog SET skills=CASE WHEN key::int%50=0 THEN ARRAY['Rust','Go'] "
            "WHEN key::int%10=0 THEN ARRAY['Go'] ELSE ARRAY['SQL'] END, "
            "min_years=CASE WHEN key::int%4=0 THEN 3 ELSE 0 END;")
        cases={'rare':"('Rust',4,true,1)",'common':"('SQL',4,true,1)",
               'overlap':"('Go',1,true,1),('Rust',4,true,1),('SQL',4,false,1),('SQL',4,true,2)",
               'disabled':"('SQL',4,false,1)"}
    guard=""" WHERE EXISTS (SELECT FROM agent_capabilities a WHERE a.owner_id=1 AND a.enabled
      AND a.skill=ANY(c.skills) AND a.years BETWEEN coalesce(c.min_years,0) AND coalesce(c.max_years,80))"""
    prior_pool=pool[:pool.index(' CROSS JOIN LATERAL')]+' CROSS JOIN current_referral_roles c\n'+pool[pool.index(" WHERE s.tool='jobs'"):]
    sql+=prior_pool.replace('VIEW scout_job_pool','VIEW previous_pool')
    old="SELECT c.key FROM pg_temp.previous_pool c"+guard
    new+=guard
for label,places in cases.items():
    setup=(f'TRUNCATE qualifications; INSERT INTO qualifications VALUES {places}; ANALYZE qualifications;'
           if skill_mode else f'UPDATE chosen SET cities={places};')
    sql+=f"""
    {setup}
    DO $check$ BEGIN
    IF EXISTS (({old} EXCEPT ALL {new}) UNION ALL ({new} EXCEPT ALL {old}))
    THEN RAISE EXCEPTION 'different keys in {label}'; END IF;
    IF EXISTS (({prior_total}) EXCEPT ALL ({grouped_total}))
    THEN RAISE EXCEPTION 'different summary for {label}'; END IF;
    END $check$;
    """
    for i in range(6):
        queries=[old,new] if skill_mode else [old,new,prior_total,grouped_total]
        for query in (queries if i%2==0 else reversed(queries)):
            sql+='EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) '+query+';\n'
sql+='ROLLBACK;'
result=subprocess.run(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
                       '-U','b4r_local','-d','postgres'],input=sql.encode(),stdout=subprocess.PIPE,
                      env=psql_env,
                      check=True,timeout=100)
output=result.stdout.decode().strip()
reports={}
for label in cases:
    variants={'prior':[],'indexed':[],'old_inventory':[],'grouped_inventory':[]}
    if skill_mode:variants={'prior':[],'indexed':[]}
    for i in range(6):
        for key in (variants if i%2==0 else reversed(variants)):
            batch,n=json.JSONDecoder().raw_decode(output)
            output=output[n:].lstrip()
            plan=batch[0]
            if i:variants[key].append(plan['Execution Time'])
            if key=='indexed' and skill_mode and label=='rare':
                assert 'catalog_skill_overlap' in json.dumps(plan),str(plan)[:1500]
            if key=='indexed' and not skill_mode and label!='all cities':
                assert 'catalog_city_expiry' in json.dumps(plan),label
    times={key:statistics.median(seq) for key,seq in variants.items()}
    reports[label]={'median_ms':times,'samples_ms':variants,'same_keys':True}
    print(label,times,flush=True)
assert not output
target='scout-skill-realistic-performance.json' if skill_realistic else ('scout-skill-performance.json' if skill_mode else 'scout-city-performance.json')
(root.parent/'research'/target).write_text(json.dumps({
    'fixture':'50000 synthetic jobs across 200 cities, every seventh job expired. Identical keys checked with EXCEPT ALL both ways.',
    'observed_catalog_roles':observed_roles if skill_realistic else None,
    'scope':(('Global selection including skill and experience checks, with skill arrays bootstrapped from current valid public catalog rows.' if skill_realistic else 'Global selection including skill and experience checks.' if skill_mode else 'Listing selection and inventory measured separately.')+' Warm cache. One warmup and five measured executions per query in alternating order. No production traffic.'),
    'results':reports},indent=2),encoding='utf8')
