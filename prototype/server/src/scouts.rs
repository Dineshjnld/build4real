//! Local, read-only matching. No model, private evidence, outreach or provider calls.
use super::*;
use serde::Deserialize;
use std::time::Duration;

#[derive(Deserialize, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Tool {
    Jobs,
    Referrals,
}
impl Tool {
    fn name(&self) -> &'static str {
        match self {
            Tool::Jobs => "jobs",
            Tool::Referrals => "referrals",
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
enum Change {
    SaveSchedule {
        tool: Tool,
        hours: i32,
        city: Option<String>,
        cities: Option<Vec<String>>,
    },
    PauseSchedule {
        tool: Tool,
        paused: bool,
    },
    RemoveSchedule {
        tool: Tool,
    },
    ReadAlerts {
        ids: Vec<String>,
    },
}

// The legacy empty city is the only way to request every city. A malformed
// multi-city input must never widen the scope to the entire employer index.
fn city_scope(city: Option<String>, cities: Option<Vec<String>>) -> Result<Vec<String>, Fail> {
    let mut selected = match (city, cities) {
        (Some(c), None) if c.is_empty() => return Ok(Vec::new()),
        (Some(c), None) => vec![c],
        (None, Some(xs)) if (1..=5).contains(&xs.len()) => xs,
        _ => return Err(bad()),
    };
    selected.sort_unstable();
    if selected.iter().any(|c| {
        c.is_empty() || c.trim() != c || c.chars().count() > 120 || c.chars().any(char::is_control)
    }) || selected.windows(2).any(|w| w[0] == w[1])
    {
        return Err(bad());
    }
    Ok(selected)
}

// All commands already hold the owner's account lock and require confirmation.
// A configuration change rotates the preference revision. Read receipts only
// apply to the exact IDs shown in the tab and never consume later alerts.
pub(super) async fn action(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    who: &str,
    v: &Value,
) -> Result<String, Fail> {
    let revision = v["revision"].as_str().ok_or_else(bad)?;
    let mut body = v.clone();
    let fields = body.as_object_mut().ok_or_else(bad)?;
    fields.remove("revision");
    fields.remove("confirm");
    let change: Change = serde_json::from_value(body).map_err(|_| bad())?;
    if let Change::ReadAlerts { ids } = change {
        if ids.is_empty() || ids.len() > 60 || ids.iter().any(|id| id.len() != 36) {
            return Err(bad());
        }
        let result = sqlx::query(
            r#"UPDATE scout_hits h SET seen=true
           FROM agent_preferences p,scout_candidates c
           WHERE h.owner_id=$1::uuid AND h.owner_id=p.owner_id AND p.revision::text=$2
             AND h.id::text=ANY($3) AND NOT h.seen
             AND c.owner_id=h.owner_id AND c.tool=h.tool AND c.item=h.item"#,
        )
        .bind(who)
        .bind(revision)
        .bind(&ids)
        .execute(&mut **tx)
        .await?;
        if result.rows_affected() != ids.len() as u64 {
            return Err(conflict());
        }
        return Ok(String::new());
    }
    let next = sqlx::query_scalar::<_, String>(
        "UPDATE agent_preferences SET revision=gen_random_uuid()
        WHERE owner_id=$1::uuid AND revision::text=$2 RETURNING revision::text",
    )
    .bind(who)
    .bind(revision)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)?;
    let result = match change {
        Change::SaveSchedule {
            tool,
            hours,
            city,
            cities,
        } => {
            if !matches!(hours, 1 | 6 | 24) || v.get("city").is_some() == v.get("cities").is_some()
            {
                return Err(bad());
            }
            let scope = city_scope(city, cities)?;
            let city = scope.first().map(String::as_str).unwrap_or("");
            let others = scope.get(1..).unwrap_or_default();
            // Reordering identical places preserves the existing watch. An
            // invalid replacement rolls back both deletion and revision.
            sqlx::query(
                "DELETE FROM scout_schedules WHERE owner_id=$1::uuid AND tool=$2 AND (city<>$3 OR other_cities<>$4::text[])",
            )
            .bind(who)
            .bind(tool.name())
            .bind(city)
            .bind(others)
            .execute(&mut **tx)
            .await?;
            sqlx::query(r#"INSERT INTO scout_schedules(owner_id,tool,hours,city,other_cities)
                SELECT m.owner_id,$2,$3,$4,$5 FROM agent_preferences m JOIN people a ON a.id=m.owner_id
                WHERE m.owner_id=$1::uuid AND NOT m.paused
                AND (($2='jobs' AND m.allow_jobs) OR ($2='referrals' AND m.allow_referrals AND NOT a.referral_hold))
                AND NOT EXISTS(SELECT FROM unnest($6::text[]) place WHERE NOT EXISTS(
                  SELECT FROM current_referral_roles WHERE split_part(job,' · ',3)=place))
                ON CONFLICT(owner_id,tool) DO UPDATE SET hours=excluded.hours,next_at=now(),paused=false
                WHERE scout_schedules.hours<>excluded.hours OR scout_schedules.paused"#)
                .bind(who).bind(tool.name()).bind(hours).bind(city).bind(others).bind(&scope).execute(&mut **tx).await?
        }
        Change::PauseSchedule { tool, paused } => {
            sqlx::query(
                r#"UPDATE scout_schedules s SET paused=$3,
                    next_at=CASE WHEN $3 THEN s.next_at ELSE now() END
                FROM agent_preferences m JOIN people a ON a.id=m.owner_id
                WHERE s.owner_id=$1::uuid AND s.owner_id=m.owner_id AND s.tool=$2 AND s.paused<>$3
                  AND ($3 OR (NOT m.paused AND CASE WHEN $2='jobs' THEN m.allow_jobs
                       ELSE m.allow_referrals AND NOT a.referral_hold END))"#,
            )
            .bind(who)
            .bind(tool.name())
            .bind(paused)
            .execute(&mut **tx)
            .await?
        }
        Change::RemoveSchedule { tool } => {
            sqlx::query("DELETE FROM scout_schedules WHERE owner_id=$1::uuid AND tool=$2")
                .bind(who)
                .bind(tool.name())
                .execute(&mut **tx)
                .await?
        }
        Change::ReadAlerts { .. } => return Err(bad()),
    };
    if result.rows_affected() != 1 {
        return Err(conflict());
    }
    Ok(next)
}

async fn run_due(pool: &PgPool) -> Result<bool, sqlx::Error> {
    let mut tx = pool.begin().await?;
    sqlx::query("SET LOCAL statement_timeout='5s'")
        .execute(&mut *tx)
        .await?;
    // Multiple servers may share the same database. Skip a member who is
    // editing settings or whose check another worker is already executing.
    let pending = sqlx::query_as::<_, (String, String)>(
        "SELECT a.id::text,s.tool FROM active_scouts s JOIN people a ON s.owner_id=a.id
       WHERE s.next_at<=now() ORDER BY s.next_at,a.id,s.tool
       LIMIT 1 FOR NO KEY UPDATE OF a SKIP LOCKED",
    )
    .fetch_optional(&mut *tx)
    .await?;
    let Some((owner, tool)) = pending else {
        tx.commit().await?;
        return Ok(false);
    };
    // A new statement sees the latest committed permission state after locking.
    sqlx::query(include_str!("run-scout.sql"))
        .bind(owner)
        .bind(tool)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(true)
}

pub(super) async fn worker(pool: PgPool) {
    loop {
        let pause = match run_due(&pool).await {
            Ok(true) => {
                tokio::task::yield_now().await;
                continue;
            }
            Ok(false) => 4,
            Err(e) => {
                let code = e
                    .as_database_error()
                    .and_then(|d| d.code())
                    .unwrap_or("connection".into());
                eprintln!("Scheduled check rolled back ({code}). Retrying in 15 seconds.");
                15
            }
        };
        tokio::time::sleep(Duration::from_secs(pause)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn city_scope_is_explicit_and_canonical() {
        assert!(city_scope(Some(String::new()), None).unwrap().is_empty());
        assert_eq!(
            city_scope(None, Some(vec!["Nellore".into(), "Kakinada".into()])).unwrap(),
            ["Kakinada", "Nellore"]
        );
        for places in [
            vec![],
            vec![""],
            vec!["City", "City"],
            vec!["Town", " Bay"],
            vec!["A", "B", "C", "D", "E", "F"],
        ] {
            assert!(city_scope(None, Some(places.into_iter().map(String::from).collect())).is_err())
        }
        assert!(city_scope(None, None).is_err());
        assert!(city_scope(Some("City".into()), Some(vec!["Town".into()])).is_err());
    }
    #[test]
    fn restrict_scheduled_tools() {
        for body in [
            json!({"op":"save_schedule","tool":"drafts","city":"","hours":6}),
            json!({"op":"save_schedule","tool":"jobs","city":"","hours":6,"email":true}),
            json!({"op":"read_alerts","ids":[],"owner":"somebody"}),
            json!({"op":"pause_schedule","tool":"jobs","paused":"false"}),
        ] {
            assert!(serde_json::from_value::<Change>(body).is_err())
        }
        assert!(serde_json::from_value::<Change>(
            json!({"op":"save_schedule","tool":"referrals","city":"","hours":24})
        )
        .is_ok());
    }
}
