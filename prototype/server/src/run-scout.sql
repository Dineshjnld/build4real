-- Recheck the gate, reconcile the current matches, save a bounded summary
-- and advance the clock atomically. One catch-up run covers missed intervals.
WITH due AS MATERIALIZED (
 SELECT * FROM active_scouts WHERE owner_id=$1::uuid AND tool=$2 AND next_at<=now()
), inventory AS MATERIALIZED (
 -- For an unrestricted schedule, aggregate at the catalog. Do not split
 -- 50,000 city labels or build a temporary copy just to compute two totals.
 SELECT ''::text AS city,count(*) AS indexed,max(c.checked) AS newest
 FROM current_referral_roles c WHERE EXISTS(SELECT FROM due WHERE city='')
 UNION ALL
 SELECT split_part(c.job,' · ',3),count(*),max(c.checked)
 FROM due d JOIN current_referral_roles c ON split_part(c.job,' · ',3)=ANY(d.cities)
 WHERE d.city<>'' GROUP BY 1
), found AS MATERIALIZED (
 SELECT c.owner_id,c.tool,c.item,CASE WHEN d.city<>'' THEN split_part(c.job,' · ',3) END AS city FROM due d
 JOIN scout_candidates c USING(owner_id,tool)
), removed AS (
 -- Keep read receipts through temporary source gaps and reimports of the
 -- same listing key. They expire with the profile or the schedule.
 DELETE FROM scout_hits h USING due d WHERE h.owner_id=d.owner_id AND h.tool=d.tool AND NOT h.seen
 AND NOT EXISTS(SELECT 1 FROM found f WHERE f.item=h.item)
), added AS (
 INSERT INTO scout_hits(owner_id,tool,item) SELECT owner_id,tool,item FROM found
 ON CONFLICT(owner_id,tool,item) DO NOTHING RETURNING item
), match_counts AS (
 SELECT f.city,count(*) AS matched,count(a.item) AS added
 FROM found f LEFT JOIN added a USING(item) GROUP BY f.city
)
UPDATE scout_schedules s SET
 next_at=d.next_at+make_interval(hours=>d.hours)*
    (1+floor(extract(epoch FROM now()-d.next_at)/(3600*d.hours)))::double precision,
 runs=(jsonb_build_array(jsonb_build_object(
   'at',statement_timestamp(),'matched',(SELECT count(*) FROM found),
   'indexed',(SELECT sum(indexed) FROM inventory),'newest',(SELECT max(newest) FROM inventory),
   'cities',coalesce((SELECT jsonb_agg(jsonb_build_object(
       'city',place,'indexed',coalesce(i.indexed,0),
       'matched',coalesce(m.matched,0),'added',coalesce(m.added,0)
    ) ORDER BY ord) FROM unnest(d.cities) WITH ORDINALITY AS places(place,ord)
    LEFT JOIN inventory i ON i.city=place LEFT JOIN match_counts m ON m.city=place),'[]'::jsonb),
   'added',(SELECT count(*) FROM added),
   'ms',round(extract(epoch FROM clock_timestamp()-statement_timestamp())*1000,2)
 ))||s.runs)-8
FROM due d WHERE s.owner_id=d.owner_id AND s.tool=d.tool;
