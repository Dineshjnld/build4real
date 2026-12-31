CREATE FUNCTION record_team_update_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 request_id uuid;
 recipient_id uuid;
BEGIN
 SELECT r.id,CASE WHEN NEW.author_id=p.owner_id THEN r.applicant ELSE p.owner_id END
 INTO request_id,recipient_id
 FROM projects p JOIN requests r ON r.project_id=p.id
 WHERE p.id=NEW.project_id AND r.state='accepted'
 AND NEW.author_id IN (p.owner_id,r.applicant);

 IF recipient_id IS NULL OR recipient_id=NEW.author_id
    OR referral_blocked(NEW.author_id,recipient_id) THEN RETURN NEW; END IF;

 -- Share the advisory lock used by the other event producers for cursor order.
 PERFORM pg_advisory_xact_lock(4826011);
 INSERT INTO agent_events(session_id,recipient,peer,incoming,channel,event_type,summary,approval,connection,delivery)
 SELECT request_id,recipient_id,NEW.author_id,true,'team','agent.message.sent','New private team update.',false,
        l.id,CASE WHEN l.id IS NULL THEN 'off' ELSE 'queued' END
 FROM (SELECT 1) AS anchor
 LEFT JOIN telegram_links l ON l.owner_id=recipient_id AND l.active AND l.mode='live';
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION record_team_update_event() FROM PUBLIC;
CREATE TRIGGER relay_team_update AFTER INSERT ON updates
 FOR EACH ROW EXECUTE FUNCTION record_team_update_event();
