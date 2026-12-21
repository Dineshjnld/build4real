use super::*;
use axum::extract::Query;
use serde::Deserialize;

pub(super) const TOPICS: [&str; 3] = ["testing", "debugging", "ownership"];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct EvidenceQuery {
    topic: Option<String>,
    edit: Option<String>,
    record: Option<String>,
}

// No optional evidence in the board, map or public agent directory. Only the
// profile editor needs the whole set. A screening preview reads one field.
pub(super) async fn evidence(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Query(q): Query<EvidenceQuery>,
) -> Result<Json<Value>, Fail> {
    let draft = q.topic.is_some();
    if draft && q.edit.is_some() || q.record.is_some() && !draft {
        return Err(bad());
    }
    let topic = q.topic.or(q.edit);
    if topic.as_deref().is_some_and(|s| !TOPICS.contains(&s)) {
        return Err(bad());
    }
    let who = api::identity(&pool, &h).await?;
    let data = sqlx::query_scalar::<_, Value>(
        r#"SELECT jsonb_build_object('revision',p.revision,'fields',
            CASE WHEN $2::text IS NULL THEN c.evidence
                 ELSE jsonb_strip_nulls(jsonb_build_object($2,c.evidence->($2::text))) END)
           FROM agent_preferences p JOIN people a ON a.id=p.owner_id
           JOIN agent_capabilities c ON c.owner_id=p.owner_id AND c.record::text IS NOT DISTINCT FROM $4::text
           WHERE a.id=nullif($1,'')::uuid AND a.notice='demo-v2'
             AND (NOT $3 OR (NOT p.paused AND p.allow_drafts AND c.enabled))
             AND a.joined>now()-interval '7 days'"#,
    )
    .bind(who)
    .bind(topic)
    .bind(draft)
    .bind(q.record)
    .fetch_optional(&pool)
    .await?
    .ok_or_else(conflict)?;
    Ok(Json(data))
}

// The outer transaction locks the account before all owner writes. Tool
// changes rotate the revision to invalidate any outstanding draft preview.
pub(super) async fn change_access(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    who: &str,
    v: &Value,
) -> Result<String, Fail> {
    let op = v["op"].as_str().ok_or_else(bad)?;
    let revision = v["revision"].as_str().ok_or_else(bad)?;
    let allowed: &[&str] = match op {
        "set_tool" => &["tool", "enabled"],
        "edit_note" => &["topic", "body"],
        "delete_note" => &["topic"],
        "revoke_answer" => &["id"],
        _ => return Err(bad()),
    };
    if v.as_object().ok_or_else(bad)?.keys().any(|k| {
        !["op", "confirm", "revision"].contains(&k.as_str()) && !allowed.contains(&k.as_str())
    }) {
        return Err(bad());
    }
    let result = match op {
        "set_tool" => {
            let tool = v["tool"]
                .as_str()
                .filter(|s| matches!(*s, "jobs" | "referrals" | "drafts"))
                .ok_or_else(bad)?;
            let enabled = v["enabled"].as_bool().ok_or_else(bad)?;
            sqlx::query_scalar(
                r#"UPDATE agent_preferences SET
              allow_jobs=CASE WHEN $3='jobs' THEN $4 ELSE allow_jobs END,
              allow_referrals=CASE WHEN $3='referrals' THEN $4 ELSE allow_referrals END,
              allow_drafts=CASE WHEN $3='drafts' THEN $4 ELSE allow_drafts END,
              revision=gen_random_uuid()
              WHERE owner_id=$1::uuid AND revision::text=$2
              AND CASE $3 WHEN 'jobs' THEN allow_jobs WHEN 'referrals' THEN allow_referrals
                       WHEN 'drafts' THEN allow_drafts END <> $4
              RETURNING revision::text"#,
            )
            .bind(who)
            .bind(revision)
            .bind(tool)
            .bind(enabled)
            .fetch_optional(&mut **tx)
            .await?
        }
        "revoke_answer" => {
            let id = v["id"].as_str().ok_or_else(bad)?;
            sqlx::query_scalar(
                r#"UPDATE referral_threads t SET withdrawn_at=now()
              FROM agent_preferences p WHERE p.owner_id=t.seeker AND t.seeker=$1::uuid
              AND p.revision::text=$2 AND t.id::text=$3 AND t.decision='share'
              AND t.withdrawn_at IS NULL RETURNING t.id::text"#,
            )
            .bind(who)
            .bind(revision)
            .bind(id)
            .fetch_optional(&mut **tx)
            .await?
        }
        _ => {
            let topic = v["topic"]
                .as_str()
                .filter(|s| TOPICS.contains(s))
                .ok_or_else(bad)?;
            let body = if op == "edit_note" {
                let value = v["body"].as_str().ok_or_else(bad)?.trim();
                if value.is_empty()
                    || value.chars().count() > 400
                    || value.chars().any(char::is_control)
                {
                    return Err(bad());
                }
                Some(value)
            } else {
                None
            };
            sqlx::query_scalar(
                r#"UPDATE agent_preferences SET
              evidence=CASE WHEN $4::text IS NULL THEN evidence - ($3::text)
                            ELSE jsonb_set(evidence,ARRAY[$3::text],to_jsonb($4::text)) END,
              revision=gen_random_uuid()
              WHERE owner_id=$1::uuid AND revision::text=$2
              AND (evidence->>($3::text)) IS DISTINCT FROM $4::text RETURNING revision::text"#,
            )
            .bind(who)
            .bind(revision)
            .bind(topic)
            .bind(body)
            .fetch_optional(&mut **tx)
            .await?
        }
    };
    result.ok_or_else(conflict)
}

// Consent references an immutable profile revision and the provider's specific
// challenge. Clients cannot write answer text or approve a different topic.
pub(super) async fn respond(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    who: &str,
    id: &str,
    v: &Value,
) -> Result<String, Fail> {
    let allowed = ["op", "id", "confirm", "revision", "topic", "decision"];
    if v.as_object()
        .ok_or_else(bad)?
        .keys()
        .any(|k| !allowed.contains(&k.as_str()))
    {
        return Err(bad());
    }
    let topic = v["topic"]
        .as_str()
        .filter(|s| TOPICS.contains(s))
        .ok_or_else(bad)?;
    let revision = v["revision"].as_str().ok_or_else(bad)?;
    let decision = match v["decision"].as_str() {
        Some(d @ ("share" | "decline")) => d,
        _ => return Err(bad()),
    };
    sqlx::query_scalar(
        r#"UPDATE referral_threads t SET decision=$5,answered_at=now()
           FROM referral_inventory o,agent_preferences p,people b,agent_capabilities c
           WHERE t.id::text=$2 AND t.offer=o.id AND t.seeker=$1::uuid
             AND o.available AND p.owner_id=t.seeker AND p.revision::text=$3 AND o.topic=$4
             AND c.owner_id=t.seeker AND c.record IS NOT DISTINCT FROM t.skill_record
             AND c.primary_version IS NOT DISTINCT FROM t.primary_version
             AND c.years BETWEEN o.minimum AND coalesce(o.max_years,80)
             AND t.decision IS NULL AND NOT t.provider_ok AND NOT t.seeker_ok
             AND b.id=o.provider AND b.notice='demo-v2' AND b.joined>now()-interval '7 days'
             AND ($5='decline' OR (NOT p.paused AND p.allow_drafts AND c.enabled AND length(c.evidence->>o.topic)>0))
           RETURNING t.id::text"#,
    )
    .bind(who)
    .bind(id)
    .bind(revision)
    .bind(topic)
    .bind(decision)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct CityQuery {
    city: String,
    #[serde(default)]
    skill: String,
}

// The map needs a summary, never chat transcripts, agent memory or member IDs.
pub(super) async fn city(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Query(q): Query<CityQuery>,
) -> Result<Json<Value>, Fail> {
    if q.city.trim().is_empty() || q.city.len() > 180 || q.skill.len() > 80 {
        return Err(bad());
    }
    let who = api::identity(&pool, &h).await?;
    let summary = sqlx::query_scalar::<_, Value>(
        r#"WITH me AS (
             SELECT p.owner_id,p.interest,p.skill,p.years,p.paused,p.allow_referrals FROM agent_preferences p
             JOIN people a ON a.id=p.owner_id WHERE p.owner_id=nullif($1,'')::uuid
             AND a.notice='demo-v2' AND a.joined>now()-interval '7 days'
           ), local AS (
             SELECT o.job,o.skill,greatest(o.minimum,o.min_years) minimum,o.listing_url,
               EXISTS(SELECT 1 FROM agent_capabilities c WHERE c.owner_id=m.owner_id AND c.enabled
                AND c.skill=o.skill AND c.years BETWEEN greatest(o.minimum,o.min_years) AND coalesce(o.max_years,80))
               AND position(lower(m.interest) in lower(o.job))>0
               AND NOT EXISTS(SELECT 1 FROM referral_threads t
                  WHERE t.offer=o.id AND t.seeker=m.owner_id) AS eligible
             FROM referral_inventory o JOIN people b ON b.id=o.provider CROSS JOIN me m
             WHERE o.available AND NOT m.paused AND m.allow_referrals AND o.provider<>m.owner_id AND b.notice='demo-v2'
               AND NOT b.referral_hold AND NOT referral_blocked(m.owner_id,o.provider)
               AND NOT EXISTS(SELECT 1 FROM people a WHERE a.id=m.owner_id AND a.referral_hold)
               AND b.joined>now()-interval '7 days' AND split_part(o.job,' · ',3)=$2
               AND ($3='' OR lower(o.skill)=lower($3))
           ) SELECT jsonb_build_object('configured',EXISTS(SELECT 1 FROM me),
             'paused',EXISTS(SELECT 1 FROM me WHERE paused),
             'disabled',EXISTS(SELECT 1 FROM me WHERE NOT allow_referrals),
             'total',(SELECT count(*) FROM local),
             'matched',(SELECT count(*) FROM local WHERE eligible),
             'results',COALESCE((SELECT jsonb_agg(jsonb_strip_nulls(to_jsonb(s))) FROM (
               SELECT job,skill,minimum,listing_url AS source FROM local WHERE eligible
               ORDER BY job,skill,minimum LIMIT 12) s),'[]'))"#,
    )
    .bind(who)
    .bind(q.city)
    .bind(q.skill)
    .fetch_one(&pool)
    .await?;
    Ok(Json(summary))
}

pub(super) async fn catalog(State(pool): State<PgPool>) -> Result<Json<Value>, Fail> {
    let rows = sqlx::query_scalar::<_, Value>(
        r#"SELECT coalesce(jsonb_agg(jsonb_build_object(
           'key',key,'job',job,'skills',skills,'source',url,'checked',checked,
           'minimum',min_years,'maximum',max_years,'until',valid_until)
           ORDER BY job,key),'[]') FROM current_referral_roles"#,
    )
    .fetch_one(&pool)
    .await?;
    Ok(Json(rows))
}
