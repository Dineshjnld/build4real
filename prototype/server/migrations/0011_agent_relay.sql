-- One Telegram identity can belong to only one demo account. Pending records
-- are consumed by a private /start followed by browser confirmation.
CREATE TABLE telegram_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid UNIQUE NOT NULL REFERENCES people ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('shared','managed')),
 mode text NOT NULL CHECK(mode IN ('silent','live','approval','summary')),
 challenge bytea UNIQUE,
 verification bytea,
 attempts smallint NOT NULL DEFAULT 0,
 expires timestamptz DEFAULT now()+interval '10 minutes',
 actor bigint UNIQUE, bot bigint UNIQUE,
 username text, credential bytea, active boolean NOT NULL DEFAULT false,
 failure text, changed timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT active OR (actor IS NOT NULL AND expires IS NULL AND username IS NOT NULL AND
                        (kind='shared' OR (bot IS NOT NULL AND credential IS NOT NULL))))
);
CREATE TABLE telegram_seen (
 endpoint text NOT NULL, update_id bigint NOT NULL, received timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(endpoint,update_id)
);
CREATE INDEX telegram_seen_time ON telegram_seen(received);
GRANT SELECT,INSERT,UPDATE,DELETE ON telegram_links TO b4r_app;
GRANT INSERT,DELETE,SELECT ON telegram_seen TO b4r_app;

-- An event doubles as its transactional outbox entry. No raw chat, answer,
-- credentials or browser trace is persisted here. Cascades erase both views.
CREATE TABLE agent_events (
 sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 event_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 session_id uuid NOT NULL, recipient uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 peer uuid NOT NULL REFERENCES people ON DELETE CASCADE, incoming boolean NOT NULL,
 channel text NOT NULL CHECK(channel IN ('team','referral')),
 event_type text NOT NULL, summary text NOT NULL, approval boolean NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 connection uuid REFERENCES telegram_links ON DELETE SET NULL, acknowledged timestamptz,
 delivery text NOT NULL CHECK(delivery IN ('off','queued','failed','delivered')),
 attempts integer NOT NULL DEFAULT 0, due timestamptz DEFAULT now()
);
CREATE INDEX agent_event_cursor ON agent_events(recipient,sequence);
CREATE INDEX agent_event_session ON agent_events(session_id);
CREATE INDEX agent_delivery ON agent_events(connection,sequence) WHERE delivery='queued';
GRANT SELECT,UPDATE(delivery,attempts,due,acknowledged),DELETE ON agent_events TO b4r_app;

CREATE FUNCTION record_agent_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 sid uuid; sender uuid; receiver uuid; category text; label text; detail text; approval_for uuid;
BEGIN
 IF TG_OP='DELETE' THEN
   DELETE FROM agent_events WHERE session_id=OLD.id;
   RETURN OLD;
 END IF;
 IF TG_TABLE_NAME='requests' THEN
   category:='team'; sid:=NEW.id;
   SELECT owner_id INTO receiver FROM projects WHERE id=NEW.project_id;
   sender:=NEW.applicant;
   IF TG_OP='INSERT' THEN
     label:='approval.requested'; detail:='Team request submitted.'; approval_for:=receiver;
   ELSE
     IF OLD.state=NEW.state THEN RETURN NEW; END IF;
     sender:=receiver; receiver:=NEW.applicant;
     IF NEW.state='accepted' THEN
       label:='collaboration.accepted'; detail:='Team request accepted.';
     ELSE
       label:='collaboration.declined'; detail:='Team request closed.';
     END IF;
   END IF;
 ELSIF TG_TABLE_NAME='referral_notes' THEN
   category:='referral'; sid:=NEW.thread; sender:=NEW.author;
   SELECT CASE WHEN t.seeker=sender THEN o.provider ELSE t.seeker END INTO receiver
    FROM referral_threads t JOIN referral_offers o ON o.id=t.offer WHERE t.id=sid;
   label:='agent.message.sent'; detail:='New private referral note.';
 ELSE
   category:='referral'; sid:=NEW.id; sender:=NEW.seeker;
   SELECT provider INTO receiver FROM referral_offers WHERE id=NEW.offer;
   IF TG_OP='INSERT' THEN
     label:='approval.requested'; detail:='Referral request submitted.'; approval_for:=receiver;
   ELSIF NEW.seeker_ok AND NEW.provider_ok AND NOT (OLD.seeker_ok AND OLD.provider_ok) THEN
     label:='collaboration.accepted'; detail:='Both participants approved the introduction.';
   ELSIF NEW.decision IS DISTINCT FROM OLD.decision THEN
     label:='agent.message.sent'; detail:='Screening response recorded.'; approval_for:=receiver;
   ELSIF (OLD.seeker_ok AND NOT NEW.seeker_ok) OR (OLD.provider_ok AND NOT NEW.provider_ok) THEN
     label:='approval.rejected'; detail:='Introduction approval withdrawn.';
   ELSIF NEW.seeker_ok<>OLD.seeker_ok OR NEW.provider_ok<>OLD.provider_ok THEN
     label:='approval.granted'; detail:='One participant approved the introduction.'; approval_for:=receiver;
   ELSE RETURN NEW;
   END IF;
   IF TG_OP='UPDATE' AND NEW.provider_ok<>OLD.provider_ok THEN
     sender:=receiver; receiver:=NEW.seeker;
     IF label='approval.granted' THEN approval_for:=receiver; END IF;
   END IF;
 END IF;
 IF receiver IS NULL OR sender=receiver THEN RETURN NEW; END IF;
 -- Serialize cursor allocation so a concurrent commit cannot skip a page.
 PERFORM pg_advisory_xact_lock(4826011);
 INSERT INTO agent_events(session_id,recipient,peer,incoming,channel,event_type,summary,approval,connection,delivery)
 SELECT sid,r.id,r.other_id,r.id=receiver,category,label,detail,r.id IS NOT DISTINCT FROM approval_for,
        l.id,CASE WHEN l.id IS NULL THEN 'off' ELSE 'queued' END
 FROM (VALUES (sender,receiver),(receiver,sender)) AS r(id,other_id)
 LEFT JOIN telegram_links l ON l.owner_id=r.id AND l.active AND
 (l.mode='live' OR (l.mode='summary' AND label<>'agent.message.sent')
    OR (l.mode IN ('summary','approval') AND approval_for=r.id))
 WHERE NOT referral_blocked(sender,receiver);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION record_agent_event() FROM PUBLIC;
CREATE TRIGGER relay_request AFTER INSERT OR UPDATE OF state OR DELETE ON requests
 FOR EACH ROW EXECUTE FUNCTION record_agent_event();
CREATE TRIGGER relay_thread AFTER INSERT OR UPDATE OF decision,seeker_ok,provider_ok OR DELETE ON referral_threads
 FOR EACH ROW EXECUTE FUNCTION record_agent_event();
CREATE TRIGGER relay_note AFTER INSERT ON referral_notes
 FOR EACH ROW EXECUTE FUNCTION record_agent_event();
