CREATE TABLE IF NOT EXISTS people(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alias text NOT NULL,
 session_hash bytea NOT NULL UNIQUE, joined timestamptz NOT NULL DEFAULT now(),
 notice text NOT NULL DEFAULT 'demo-v1', sharing boolean NOT NULL DEFAULT false,
 skills text NOT NULL DEFAULT '', availability text NOT NULL DEFAULT ''
);
ALTER TABLE people ADD COLUMN IF NOT EXISTS referral_hold boolean NOT NULL DEFAULT false;
ALTER TABLE people ADD COLUMN IF NOT EXISTS workspace_view text NOT NULL DEFAULT 'overview'
 CHECK(workspace_view IN ('overview','jobs','offers','inbox','projects','startup'));
ALTER TABLE people ADD COLUMN IF NOT EXISTS workspace_revision integer NOT NULL DEFAULT 0
 CHECK(workspace_revision>=0);
-- Legacy demo cookies are imported once. A revoked cookie must never
-- become valid again just because the local schema was reapplied.
CREATE TABLE IF NOT EXISTS account_passkeys(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 credential_id bytea NOT NULL UNIQUE,
 passkey jsonb NOT NULL CHECK(jsonb_typeof(passkey)='object'),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 48),
 added timestamptz NOT NULL DEFAULT now(), last_used timestamptz,
 UNIQUE(owner_id,id)
);
CREATE TABLE IF NOT EXISTS account_sessions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 session_hash bytea NOT NULL UNIQUE,
 key_id uuid,
 device text NOT NULL CHECK(length(device) BETWEEN 1 AND 60),
 issued timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL,
 FOREIGN KEY(owner_id,key_id) REFERENCES account_passkeys(owner_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS sessions_by_owner ON account_sessions(owner_id,expires DESC);
CREATE INDEX IF NOT EXISTS sessions_expiring ON account_sessions(expires);
ALTER TABLE people ADD COLUMN IF NOT EXISTS session_migrated boolean NOT NULL DEFAULT false;
INSERT INTO account_sessions(owner_id,session_hash,device,issued,expires)
 SELECT id,session_hash,'Original browser',joined,joined+interval '7 days' FROM people
 WHERE NOT session_migrated AND joined>now()-interval '7 days' ON CONFLICT DO NOTHING;
UPDATE people SET session_migrated=true WHERE NOT session_migrated;
ALTER TABLE people ALTER COLUMN session_migrated SET DEFAULT true;
CREATE OR REPLACE FUNCTION session_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('b4r_referrals',CASE WHEN TG_OP='DELETE' THEN OLD.owner_id ELSE NEW.owner_id END::text);
 RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER session_updates AFTER INSERT OR DELETE ON account_sessions
 FOR EACH ROW EXECUTE FUNCTION session_changed();
CREATE TABLE IF NOT EXISTS projects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 name text NOT NULL, brief text NOT NULL, first_task text NOT NULL, skill text NOT NULL,
 minutes integer NOT NULL CHECK(minutes BETWEEN 1 AND 10080), done text NOT NULL,
 stage text NOT NULL DEFAULT 'open' CHECK(stage IN ('open','active','review','shipped','paused')),
 revision integer NOT NULL DEFAULT 1, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES projects ON DELETE CASCADE,
 applicant uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 note text NOT NULL, state text NOT NULL DEFAULT 'pending',
 evidence text, public_credit boolean NOT NULL DEFAULT false,
 UNIQUE(project_id,applicant)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_member ON requests(project_id) WHERE state='accepted';
CREATE TABLE IF NOT EXISTS updates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid REFERENCES projects ON DELETE CASCADE,
 author_id uuid REFERENCES people ON DELETE CASCADE, note text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS receipts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient uuid REFERENCES people ON DELETE CASCADE,
 project_id uuid REFERENCES projects ON DELETE CASCADE, event text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(recipient,project_id,event)
);
CREATE INDEX IF NOT EXISTS projects_feed ON projects(stage,created DESC);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS hub text;
CREATE TABLE IF NOT EXISTS startups(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL UNIQUE REFERENCES people ON DELETE CASCADE,
 name text NOT NULL, city text NOT NULL, careers text NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected')),
 submitted timestamptz NOT NULL DEFAULT now(), reviewed timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS startup_directory_entry ON startups(city,careers) WHERE state='approved';
CREATE TABLE IF NOT EXISTS opportunities(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 name text NOT NULL, city text NOT NULL, category text NOT NULL,
 organizer text NOT NULL, url text NOT NULL, deadline timestamptz NOT NULL,
 starts timestamptz, submitted timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected')),
 reviewed timestamptz, UNIQUE(owner_id,url), CHECK(starts IS NULL OR starts>=deadline)
);
CREATE INDEX IF NOT EXISTS upcoming_opportunities ON opportunities(deadline) WHERE state='approved';
CREATE INDEX IF NOT EXISTS requests_by_person ON requests(applicant);
CREATE INDEX IF NOT EXISTS updates_by_project ON updates(project_id,created);
-- A private thread belongs to one accepted pairing, even when a project reopens.
CREATE OR REPLACE FUNCTION close_team_thread() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM updates WHERE project_id=OLD.project_id;
 UPDATE projects SET stage='open', revision=revision+1
 WHERE id=OLD.project_id AND stage IN ('active','review');
 RETURN OLD;
END;
$$;
CREATE OR REPLACE TRIGGER close_team_thread_on_departure
 AFTER DELETE ON requests FOR EACH ROW WHEN (OLD.state='accepted')
 EXECUTE FUNCTION close_team_thread();

CREATE TABLE IF NOT EXISTS locality_hubs(
 label text PRIMARY KEY, geoname_id bigint UNIQUE NOT NULL,
 lon double precision NOT NULL,
 lat double precision NOT NULL
);
ALTER TABLE locality_hubs DROP CONSTRAINT IF EXISTS locality_hubs_lon_check,
 DROP CONSTRAINT IF EXISTS locality_hubs_lat_check;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='locality_hubs'::regclass AND conname='valid_world_point') THEN
 ALTER TABLE locality_hubs ADD CONSTRAINT valid_world_point CHECK(lon BETWEEN -180 AND 180 AND lat BETWEEN -90 AND 90);
 END IF;
END $$;

-- Only profiles created under the automatic deletion notice are eligible.
CREATE INDEX IF NOT EXISTS demo_expiry ON people(joined,id) WHERE notice='demo-v2';
CREATE OR REPLACE FUNCTION expire_demo_batch() RETURNS bigint LANGUAGE sql AS $$
 WITH expired AS (
    SELECT id FROM people
    WHERE notice='demo-v2' AND joined<=now()-interval '7 days'
    ORDER BY joined,id LIMIT 100 FOR UPDATE SKIP LOCKED
 ), removed AS (
    DELETE FROM people p USING expired e WHERE p.id=e.id RETURNING p.id
 )
 SELECT count(*) FROM removed;
$$;

ALTER TABLE startups ADD COLUMN IF NOT EXISTS sector text;

ALTER TABLE startups ADD COLUMN IF NOT EXISTS summary text;

ALTER TABLE startups ADD COLUMN IF NOT EXISTS website text;

ALTER TABLE startups ADD COLUMN IF NOT EXISTS work_mode text;

-- Private, adult-only demo. Deleting either profile revokes the linked thread.
CREATE TABLE IF NOT EXISTS agent_preferences(
 owner_id uuid PRIMARY KEY REFERENCES people ON DELETE CASCADE,
 interest text NOT NULL, years integer NOT NULL CHECK(years BETWEEN 0 AND 80),
 skill text NOT NULL, project text NOT NULL, revision uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE IF NOT EXISTS referral_offers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 provider uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 job text NOT NULL, skill text NOT NULL, minimum integer NOT NULL CHECK(minimum BETWEEN 0 AND 80),
 UNIQUE(provider,job)
);
CREATE TABLE IF NOT EXISTS referral_threads(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 offer uuid NOT NULL REFERENCES referral_offers ON DELETE CASCADE,
 seeker uuid NOT NULL REFERENCES agent_preferences(owner_id) ON DELETE CASCADE,
 seeker_ok boolean NOT NULL DEFAULT false, provider_ok boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(offer,seeker)
);
CREATE TABLE IF NOT EXISTS referral_notes(
 thread uuid NOT NULL REFERENCES referral_threads ON DELETE CASCADE,
 author uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS referral_notes_thread ON referral_notes(thread,created);
CREATE INDEX IF NOT EXISTS referral_by_seeker ON referral_threads(seeker);

-- Replacing the base profile cascades to all outgoing threads. Changing
-- just one optional note withdraws that answer without deleting the chat.
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS evidence jsonb
 NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(evidence)='object'
 AND (evidence - ARRAY['testing','debugging','ownership'])='{}'::jsonb);
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false;
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS allow_jobs boolean NOT NULL DEFAULT true;
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS allow_referrals boolean NOT NULL DEFAULT true;
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS allow_drafts boolean NOT NULL DEFAULT true;
ALTER TABLE referral_offers ADD COLUMN IF NOT EXISTS topic text
 CHECK(topic IN ('testing','debugging','ownership'));
ALTER TABLE referral_threads ADD COLUMN IF NOT EXISTS decision text
 CHECK(decision IN ('share','decline'));
ALTER TABLE referral_threads ADD COLUMN IF NOT EXISTS answered_at timestamptz;
ALTER TABLE referral_threads ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;
-- A thread keeps the original immutable ID even after erasure. A replacement
-- project cannot inherit an earlier disclosure.
CREATE TABLE IF NOT EXISTS skill_projects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES agent_preferences(owner_id) ON DELETE CASCADE,
 skill text NOT NULL CHECK(length(skill) BETWEEN 1 AND 60),
 years integer NOT NULL CHECK(years BETWEEN 0 AND 80),
 project text NOT NULL CHECK(length(project) BETWEEN 1 AND 500),
 source text NOT NULL CHECK(source IN ('project','resume','github')),
 repository text CHECK(length(repository) BETWEEN 3 AND 140),
 enabled boolean NOT NULL DEFAULT true,
 evidence jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(evidence)='object'
 AND (evidence - ARRAY['testing','debugging','ownership'])='{}'::jsonb),
 CHECK((source='github')=(repository IS NOT NULL)),
 UNIQUE(owner_id,skill)
);
CREATE INDEX IF NOT EXISTS projects_by_skill ON skill_projects(skill,years) WHERE enabled;
ALTER TABLE referral_threads ADD COLUMN IF NOT EXISTS skill_record uuid;
-- NULL identifies the original primary version, including existing grants.
-- Rotating to a fresh UUID prevents a restored profile reusing old consent.
ALTER TABLE agent_preferences ADD COLUMN IF NOT EXISTS primary_version uuid;
ALTER TABLE referral_threads ADD COLUMN IF NOT EXISTS primary_version uuid;
CREATE INDEX IF NOT EXISTS thread_skill ON referral_threads(skill_record) WHERE skill_record IS NOT NULL;
CREATE OR REPLACE VIEW agent_capabilities AS
 SELECT owner_id,NULL::uuid AS record,skill,years,project,evidence,true AS enabled,primary_version FROM agent_preferences
 UNION ALL
 SELECT owner_id,id,skill,years,project,evidence,enabled,NULL::uuid FROM skill_projects;
CREATE OR REPLACE FUNCTION withdraw_skill() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE referral_threads SET withdrawn_at=now()
 WHERE seeker=OLD.owner_id AND skill_record=OLD.id;
 RETURN OLD;
END $$;
CREATE OR REPLACE TRIGGER skill_removed BEFORE DELETE ON skill_projects
 FOR EACH ROW EXECUTE FUNCTION withdraw_skill();
CREATE OR REPLACE FUNCTION protect_skill_notes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT (NEW.evidence @> OLD.evidence) THEN
  RAISE EXCEPTION 'Existing notes require a replacement skill version';
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER skill_notes_append BEFORE UPDATE OF evidence ON skill_projects
 FOR EACH ROW EXECUTE FUNCTION protect_skill_notes();
CREATE OR REPLACE FUNCTION append_screening_note(uuid,text,text,text,text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH saved AS (
  UPDATE public.skill_projects s SET evidence=s.evidence || jsonb_build_object($4,$5)
  FROM public.referral_threads t JOIN public.referral_offers o ON o.id=t.offer,
       public.agent_preferences m, public.people p
  WHERE s.owner_id=$1 AND s.id::text=$2 AND s.enabled
   AND t.id::text=$3 AND t.seeker=s.owner_id AND t.skill_record=s.id
   AND t.decision IS NULL AND t.withdrawn_at IS NULL
   AND o.skill=s.skill AND o.topic=$4 AND NOT (s.evidence ? $4)
   AND $4 IN ('testing','debugging','ownership') AND length(trim($5)) BETWEEN 1 AND 400
   AND m.owner_id=s.owner_id AND NOT m.paused AND m.allow_drafts
   AND p.id=m.owner_id AND p.notice='demo-v2' AND p.joined>now()-interval '7 days'
   AND NOT p.referral_hold
  RETURNING s.id
 ) SELECT EXISTS(SELECT FROM saved)
$$;
-- Enforce this at write time so a later edit (even restoring the old text)
-- can never inherit an earlier disclosure grant.
CREATE OR REPLACE FUNCTION withdraw_changed_answers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (OLD.skill,OLD.project,OLD.years) IS DISTINCT FROM (NEW.skill,NEW.project,NEW.years) THEN
   NEW.primary_version:=gen_random_uuid();
   UPDATE referral_threads SET withdrawn_at=now()
   WHERE seeker=OLD.owner_id AND skill_record IS NULL
     AND primary_version IS NOT DISTINCT FROM OLD.primary_version;
   RETURN NEW;
 END IF;
 UPDATE referral_threads t SET withdrawn_at=now()
 FROM referral_offers o WHERE t.seeker=OLD.owner_id AND o.id=t.offer AND t.skill_record IS NULL
 AND t.decision='share' AND t.withdrawn_at IS NULL AND o.topic IS NOT NULL
 AND (OLD.evidence->o.topic) IS DISTINCT FROM (NEW.evidence->o.topic);
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER note_changed BEFORE UPDATE OF evidence,skill,project,years ON agent_preferences
 FOR EACH ROW EXECUTE FUNCTION withdraw_changed_answers();
CREATE INDEX IF NOT EXISTS referral_by_city_skill
 ON referral_offers(split_part(job,' · ',3),lower(skill));
CREATE INDEX IF NOT EXISTS preference_by_skill ON agent_preferences(skill,years);

-- Send invalidations only on commit. No profile text, questions, answers or
-- message contents are published through the database notification channel.
CREATE OR REPLACE FUNCTION referral_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 who uuid;
 source uuid;
 target uuid;
BEGIN
 IF TG_TABLE_NAME='referral_threads' THEN
   IF TG_OP='DELETE' THEN
     source:=OLD.seeker;
     target:=OLD.offer;
   ELSE
     source:=NEW.seeker;
     target:=NEW.offer;
   END IF;
   PERFORM pg_notify('b4r_referrals',source::text);
   PERFORM pg_notify('b4r_referrals',provider::text) FROM referral_offers WHERE id=target;
 ELSIF TG_TABLE_NAME='referral_notes' THEN
   SELECT t.seeker,o.provider INTO source,who
   FROM referral_threads t JOIN referral_offers o ON o.id=t.offer WHERE t.id=NEW.thread;
   PERFORM pg_notify('b4r_referrals',source::text);
   PERFORM pg_notify('b4r_referrals',who::text);
 ELSIF TG_TABLE_NAME='referral_offers' THEN
   IF TG_OP='DELETE' THEN
     PERFORM pg_notify('b4r_referrals',OLD.provider::text);
     PERFORM pg_notify('b4r_referrals',owner_id::text) FROM agent_preferences p JOIN agent_capabilities c USING(owner_id)
       WHERE NOT paused AND allow_referrals AND c.enabled AND c.skill=OLD.skill AND c.years>=OLD.minimum AND position(lower(interest) in lower(OLD.job))>0
         AND NOT referral_blocked(owner_id,OLD.provider);
   ELSE
     PERFORM pg_notify('b4r_referrals',NEW.provider::text);
     PERFORM pg_notify('b4r_referrals',owner_id::text) FROM agent_preferences p JOIN agent_capabilities c USING(owner_id)
       WHERE NOT paused AND allow_referrals AND c.enabled AND c.skill=NEW.skill AND c.years>=NEW.minimum AND position(lower(interest) in lower(NEW.job))>0
         AND NOT referral_blocked(owner_id,NEW.provider);
   END IF;
 ELSIF TG_TABLE_NAME='agent_preferences' THEN
   PERFORM pg_notify('b4r_referrals',CASE WHEN TG_OP='DELETE' THEN OLD.owner_id ELSE NEW.owner_id END::text);
 ELSE
   PERFORM pg_notify('b4r_referrals',OLD.id::text);
 END IF;
 RETURN NULL;
END;
$$;
CREATE OR REPLACE TRIGGER inbox_changed AFTER INSERT OR UPDATE OR DELETE ON referral_threads
 FOR EACH ROW EXECUTE FUNCTION referral_changed();
CREATE OR REPLACE TRIGGER message_arrived AFTER INSERT ON referral_notes
 FOR EACH ROW EXECUTE FUNCTION referral_changed();
CREATE OR REPLACE TRIGGER offer_changed AFTER INSERT OR DELETE ON referral_offers
 FOR EACH ROW EXECUTE FUNCTION referral_changed();
CREATE OR REPLACE TRIGGER memory_changed AFTER INSERT OR DELETE OR UPDATE OF revision,paused ON agent_preferences
 FOR EACH ROW EXECUTE FUNCTION referral_changed();
CREATE OR REPLACE TRIGGER account_removed AFTER DELETE ON people
 FOR EACH ROW EXECUTE FUNCTION referral_changed();

-- Only the publisher's ingestion process can populate this table. Browser
-- requests can reference a current role, never supply an arbitrary source.
CREATE TABLE IF NOT EXISTS referral_catalog (
 key text PRIMARY KEY,
 job text NOT NULL,
 url text NOT NULL CHECK(url LIKE 'https://%'),
 skills text[] NOT NULL,
 checked timestamptz NOT NULL,
 valid_until timestamptz NOT NULL,
 min_years int,
 max_years int
);
ALTER TABLE referral_offers ADD COLUMN IF NOT EXISTS listing_key text;
ALTER TABLE referral_offers ADD COLUMN IF NOT EXISTS listing_url text;
ALTER TABLE referral_catalog ADD COLUMN IF NOT EXISTS imported_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS referral_catalog_stamp ON referral_catalog(imported_at);
-- Use the same immutable expression used for the canonical city in a job.
-- Do not put now() into a partial index. Expiry is rechecked on every read.
CREATE INDEX IF NOT EXISTS catalog_city_expiry
 ON referral_catalog(split_part(job,' · ',3),valid_until) INCLUDE(checked);
CREATE INDEX IF NOT EXISTS catalog_skill_overlap ON referral_catalog USING gin(skills);
CREATE INDEX IF NOT EXISTS referral_offer_source ON referral_offers(listing_key);
CREATE OR REPLACE VIEW current_referral_roles AS
 SELECT * FROM referral_catalog WHERE checked<=now() AND valid_until>now();
CREATE OR REPLACE VIEW referral_inventory AS
 SELECT o.*,c.checked,c.valid_until,c.min_years,c.max_years,
   (o.listing_key IS NULL OR c.key IS NOT NULL) AS available
 FROM referral_offers o LEFT JOIN current_referral_roles c
 ON c.key=o.listing_key AND c.job=o.job AND c.url=o.listing_url
 AND o.skill=ANY(c.skills)
 AND o.minimum BETWEEN coalesce(c.min_years,0) AND coalesce(c.max_years,80);

-- Referral safety actions never require disclosing a peer's account ID.
CREATE TABLE IF NOT EXISTS referral_blocks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 peer uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 job text NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 CHECK(owner_id<>peer), UNIQUE(owner_id,peer)
);
CREATE INDEX IF NOT EXISTS blocked_peer ON referral_blocks(peer,owner_id);
CREATE OR REPLACE FUNCTION referral_blocked(a uuid,b uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM referral_blocks WHERE (owner_id=a AND peer=b) OR (owner_id=b AND peer=a))
$$;
CREATE TABLE IF NOT EXISTS referral_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reporter uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 subject uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 job text NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL CHECK(reason IN ('Spam','Harassment','Request for payment','Impersonation','Privacy concern','Misleading listing','Other')),
 detail text CHECK(length(detail) BETWEEN 1 AND 350),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','reviewed','restricted')),
 reviewed timestamptz,
 CHECK(reporter<>subject)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_report ON referral_reports(reporter,subject) WHERE state='pending';
CREATE INDEX IF NOT EXISTS reports_by_subject ON referral_reports(subject);
CREATE INDEX IF NOT EXISTS reports_by_owner ON referral_reports(reporter,created DESC);
CREATE TABLE IF NOT EXISTS referral_progress(
 thread uuid NOT NULL REFERENCES referral_threads ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 stage text NOT NULL CHECK(stage IN ('Referred','Applied','Interviewing','Offer received','Hired','Not proceeding')),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 changed timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(thread,owner_id)
);
CREATE INDEX IF NOT EXISTS progress_by_owner ON referral_progress(owner_id);

-- Only a reviewer can change state. Restriction is a human decision which
-- ends referral access for this demo account, including its open conversations.
CREATE OR REPLACE FUNCTION decide_referral_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF OLD.state<>'pending' OR NEW.state NOT IN ('reviewed','restricted') THEN
  RAISE EXCEPTION 'Invalid report transition';
 END IF;
 NEW.reviewed:=now();
 IF NEW.state='restricted' THEN
  UPDATE public.people SET referral_hold=true WHERE id=NEW.subject;
  DELETE FROM public.referral_offers WHERE provider=NEW.subject;
  DELETE FROM public.referral_threads WHERE seeker=NEW.subject;
  PERFORM pg_notify('b4r_referrals',NEW.subject::text);
 END IF;
 PERFORM pg_notify('b4r_referrals',NEW.reporter::text);
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER decide_report BEFORE UPDATE OF state ON referral_reports
 FOR EACH ROW EXECUTE FUNCTION decide_referral_report();

-- Scheduled scouts belong to a single version of the underlying search profile.
-- Replacing or forgetting that profile cancels the schedules and their receipts.
CREATE TABLE IF NOT EXISTS scout_schedules (
 owner_id uuid NOT NULL REFERENCES agent_preferences(owner_id) ON DELETE CASCADE,
 tool text NOT NULL CHECK(tool IN ('jobs','referrals')),
 hours int NOT NULL CHECK(hours IN (1,6,24)),
 city text NOT NULL DEFAULT '' CHECK(length(city)<=120),
 paused boolean NOT NULL DEFAULT false,
 next_at timestamptz NOT NULL DEFAULT now(),
 runs jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(runs)='array' AND jsonb_array_length(runs)<=8),
 PRIMARY KEY(owner_id,tool)
);
-- Existing city values remain the first member of the saved scope. No backfill
-- or rewriting of existing receipts is necessary when upgrading a running demo.
ALTER TABLE scout_schedules ADD COLUMN IF NOT EXISTS other_cities text[] NOT NULL DEFAULT '{}'
 CHECK(cardinality(other_cities)<=4 AND (city<>'' OR cardinality(other_cities)=0)
   AND array_position(other_cities,NULL) IS NULL AND NOT city=ANY(other_cities)
   AND NOT ''=ANY(other_cities));
CREATE INDEX IF NOT EXISTS scout_ready ON scout_schedules(next_at,owner_id) WHERE NOT paused;
CREATE TABLE IF NOT EXISTS scout_hits (
 owner_id uuid NOT NULL,
 tool text NOT NULL,
 item text NOT NULL,
 id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 discovered timestamptz NOT NULL DEFAULT now(),
 seen boolean NOT NULL DEFAULT false,
 FOREIGN KEY(owner_id,tool) REFERENCES scout_schedules ON DELETE CASCADE,
 PRIMARY KEY(owner_id,tool,item)
);

-- Only opt-in, active and unexpired owners enter the scheduler. Read and run
-- paths use the same gates, including the restrictions on referral discovery.
CREATE OR REPLACE VIEW active_scouts AS
 SELECT s.owner_id,s.tool,s.hours,s.city,s.next_at,m.interest,m.skill,m.years,
   CASE WHEN s.city='' THEN '{}'::text[] ELSE array_prepend(s.city,s.other_cities) END AS cities
 FROM scout_schedules s JOIN agent_preferences m USING(owner_id)
 JOIN people a ON a.id=s.owner_id
 WHERE a.notice='demo-v2' AND a.joined>now()-interval '7 days'
   AND NOT s.paused AND NOT m.paused
   AND ((s.tool='jobs' AND m.allow_jobs)
     OR (s.tool='referrals' AND m.allow_referrals AND NOT a.referral_hold));

-- Preselect global openings by enabled skills once per owner. The final
-- per-skill experience check below remains authoritative for both branches.
CREATE OR REPLACE VIEW scout_job_pool AS
 SELECT s.owner_id,s.tool,s.interest,c.key,c.job,c.url,c.checked,c.valid_until,c.skills,c.min_years,c.max_years
 FROM active_scouts s
 CROSS JOIN LATERAL (
   SELECT array_agg(DISTINCT a.skill::text) AS wanted
   FROM agent_capabilities a WHERE a.owner_id=s.owner_id AND a.enabled
 ) policy
 JOIN current_referral_roles c ON c.skills && policy.wanted
 WHERE s.tool='jobs' AND cardinality(s.cities)=0
 UNION ALL
 SELECT s.owner_id,s.tool,s.interest,c.key,c.job,c.url,c.checked,c.valid_until,c.skills,c.min_years,c.max_years
 FROM active_scouts s JOIN current_referral_roles c ON split_part(c.job,' · ',3)=ANY(s.cities)
 WHERE s.tool='jobs' AND cardinality(s.cities)>0;

-- Re-evaluate availability when reading a receipt. An expired role, blocked
-- member or existing introduction disappears before the next scheduled run.
CREATE OR REPLACE VIEW scout_candidates AS
 SELECT c.owner_id,c.tool,c.key AS item,c.job,c.url,c.checked,c.valid_until,
        position(lower(c.interest) in lower(c.job))>0 AS priority
 FROM scout_job_pool c
 WHERE EXISTS (
  SELECT 1 FROM agent_capabilities a WHERE a.owner_id=c.owner_id AND a.enabled
  AND a.skill=ANY(c.skills) AND a.years BETWEEN coalesce(c.min_years,0) AND coalesce(c.max_years,80)
  AND (c.min_years IS NOT NULL OR a.years>0)
  AND ((c.min_years IS NOT NULL AND a.years>0) OR
       split_part(c.job,' · ',2) !~* '\m(senior|sr|staff|principal|lead|director|head|vp|manager|architect)\M'))
 UNION ALL
 SELECT s.owner_id,s.tool,o.id::text,o.job,o.listing_url,o.checked,o.valid_until,true
 FROM active_scouts s JOIN agent_capabilities a ON a.owner_id=s.owner_id AND a.enabled
 JOIN referral_inventory o ON o.skill=a.skill
 JOIN people p ON p.id=o.provider
 WHERE s.tool='referrals' AND o.available AND o.listing_key IS NOT NULL
   AND p.notice='demo-v2' AND p.joined>now()-interval '7 days' AND NOT p.referral_hold
   AND o.provider<>s.owner_id AND NOT referral_blocked(s.owner_id,o.provider)
   AND a.years BETWEEN greatest(o.minimum,o.min_years) AND coalesce(o.max_years,80)
   AND position(lower(s.interest) in lower(o.job))>0
   AND (s.city='' OR split_part(o.job,' · ',3)=ANY(s.cities))
   AND NOT EXISTS(SELECT 1 FROM referral_threads t WHERE t.offer=o.id AND t.seeker=s.owner_id);

CREATE OR REPLACE FUNCTION scout_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('b4r_referrals',CASE WHEN TG_OP='DELETE' THEN OLD.owner_id ELSE NEW.owner_id END::text);
 RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER scout_updated AFTER INSERT OR UPDATE OR DELETE ON scout_schedules
 FOR EACH ROW EXECUTE FUNCTION scout_changed();
CREATE OR REPLACE TRIGGER scout_read AFTER UPDATE OF seen ON scout_hits
 FOR EACH ROW EXECUTE FUNCTION scout_changed();

-- Activity and graph contents are private to the profile and expire with it.
CREATE TABLE IF NOT EXISTS studio_settings(
 owner_id uuid PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
 graph jsonb NOT NULL CHECK (jsonb_typeof(graph)='object' AND octet_length(graph::text)<=65536),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE studio_settings ENABLE ROW LEVEL SECURITY;
DO $studio$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='studio_settings' AND policyname='studio_owner') THEN
  CREATE POLICY studio_owner ON studio_settings TO b4r_app
    USING (owner_id=nullif(current_setting('b4r.studio_owner',true),'')::uuid)
    WITH CHECK (owner_id=nullif(current_setting('b4r.studio_owner',true),'')::uuid);
 END IF;
END $studio$;
