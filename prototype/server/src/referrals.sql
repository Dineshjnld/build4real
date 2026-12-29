-- Only the owner sees private search criteria. Offers are pseudonymous.
WITH active AS NOT MATERIALIZED (SELECT id,alias,joined,referral_hold FROM people WHERE joined>now()-interval '7 days' AND notice='demo-v2'),
me AS (SELECT id,joined,referral_hold FROM active WHERE id=nullif($1,'')::uuid),
offers AS (SELECT o.* FROM referral_inventory o JOIN active a ON a.id=o.provider CROSS JOIN me
           WHERE NOT me.referral_hold AND NOT a.referral_hold AND NOT referral_blocked(me.id,o.provider))
SELECT jsonb_build_object(
 'expires',me.joined+interval '7 days',
 'restricted',me.referral_hold,
 'blocks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'job',b.job,'created',b.created) ORDER BY b.created DESC)
                    FROM referral_blocks b JOIN active a ON a.id=b.peer WHERE b.owner_id=me.id),'[]'),
 'reports',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'job',r.job,'created',r.created,'state',
                    CASE WHEN r.state='pending' THEN 'pending' ELSE 'reviewed' END,'reason',r.reason) ORDER BY r.created DESC)
                    FROM referral_reports r JOIN active a ON a.id=r.subject WHERE r.reporter=me.id),'[]'),
 'catalog',(SELECT max(imported_at) FROM current_referral_roles),
 'schedules',coalesce((SELECT jsonb_object_agg(s.tool,jsonb_build_object(
    'hours',s.hours,'city',array_to_string(array_prepend(s.city,s.other_cities),', '),
    'cities',CASE WHEN s.city='' THEN '{}'::text[] ELSE array_prepend(s.city,s.other_cities) END,
    'paused',s.paused,'next',s.next_at,'runs',s.runs,
    'active',EXISTS(SELECT 1 FROM active_scouts x WHERE x.owner_id=s.owner_id AND x.tool=s.tool)
   )) FROM scout_schedules s WHERE s.owner_id=me.id),'{}'),
 'alerts',coalesce((SELECT jsonb_agg(to_jsonb(hit) ORDER BY hit.discovered DESC,hit.priority DESC,hit.job,hit.id)
   FROM (SELECT h.id,h.tool,h.item,h.discovered,c.priority,c.job,c.url,c.checked,c.valid_until
     FROM scout_hits h JOIN scout_candidates c USING(owner_id,tool,item)
     WHERE h.owner_id=me.id AND NOT h.seen
     ORDER BY h.discovered DESC,c.priority DESC,c.job,h.id LIMIT 60) hit),'[]'),
 'memory',(SELECT jsonb_build_object('skill',skill,'years',years,'interest',interest,'project',project,'revision',revision,'paused',paused,
            'skills',coalesce((SELECT jsonb_agg(jsonb_build_object('record',s.id,'skill',s.skill,'years',s.years,
              'source',s.source,'enabled',s.enabled,'topics',ARRAY(SELECT jsonb_object_keys(s.evidence) ORDER BY 1)) ORDER BY s.skill)
              FROM skill_projects s WHERE s.owner_id=me.id),'[]'),
            'tools',jsonb_build_object('jobs',allow_jobs,'referrals',allow_referrals,'drafts',allow_drafts),
            'topics',ARRAY(SELECT jsonb_object_keys(evidence) ORDER BY 1))
           FROM agent_preferences WHERE owner_id=me.id),
 'offers',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'mine',provider=me.id,'job',job,'skill',skill,
                    'verifiedUntil',(SELECT v.expires FROM referral_attestations v
                      WHERE v.offer=o.id AND v.provider=o.provider AND v.listing=o.job AND v.expires>now() AND o.available),
                    'minimum',greatest(minimum,min_years),'maximum',max_years,'topic',topic,
                    'source',listing_url,'checked',checked,'until',valid_until,'available',available) ORDER BY job,id)
                    FROM offers o WHERE available OR provider=me.id OR EXISTS(
                      SELECT 1 FROM referral_threads t WHERE t.offer=o.id AND t.seeker=me.id)),'[]'),
 'threads',COALESCE((SELECT jsonb_agg(jsonb_build_object(
  'id',t.id,'offer',t.offer,'provider',o.provider=me.id,
  'mine',CASE WHEN t.seeker=me.id THEN t.seeker_ok ELSE t.provider_ok END,
  'theirs',CASE WHEN t.seeker=me.id THEN t.provider_ok ELSE t.seeker_ok END,
  'answer',p.project,'years',p.years,'created',t.created,
  'record',CASE WHEN t.seeker=me.id THEN t.skill_record END,'removed',p.owner_id IS NULL,
  'progress',(SELECT jsonb_build_object('stage',rp.stage,'changed',rp.changed,'revision',rp.revision)
              FROM referral_progress rp WHERE rp.thread=t.id AND rp.owner_id=me.id),
  'decision',CASE WHEN t.withdrawn_at IS NULL THEN t.decision ELSE 'withdrawn' END,
  'answeredAt',coalesce(t.withdrawn_at,t.answered_at),
  'eligible',p.owner_id IS NOT NULL AND o.available AND p.years BETWEEN o.minimum AND coalesce(o.max_years,80),
  'evidence',CASE WHEN t.decision='share' AND t.withdrawn_at IS NULL THEN p.evidence->>o.topic END,
  'peer',CASE WHEN t.provider_ok AND t.seeker_ok THEN CASE WHEN t.seeker=me.id THEN b.alias ELSE a.alias END END,
  'notes',CASE WHEN t.provider_ok AND t.seeker_ok THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('mine',n.author=me.id,'body',n.body,'created',n.created) ORDER BY n.created) FROM referral_notes n WHERE n.thread=t.id),'[]') ELSE '[]'::jsonb END
 ) ORDER BY t.created DESC) FROM referral_threads t JOIN offers o ON o.id=t.offer
 JOIN active a ON a.id=t.seeker JOIN active b ON b.id=o.provider
 LEFT JOIN agent_capabilities p ON p.owner_id=t.seeker AND p.record IS NOT DISTINCT FROM t.skill_record
      AND p.primary_version IS NOT DISTINCT FROM t.primary_version
 WHERE me.id IN (t.seeker,o.provider)),'[]')
) FROM me
