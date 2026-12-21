use super::*;
type Tx<'a> = sqlx::Transaction<'a, sqlx::Postgres>;

// Both directions take the same transaction-scoped lock. Read block status in
// the next statement so a request waiting on a concurrent block sees its commit.
async fn lock_pair(tx: &mut Tx<'_>, who: &str, peer: &str) -> Result<(), Fail> {
    if who == peer {
        return Err(conflict());
    }
    sqlx::query(
        "SELECT pg_advisory_xact_lock(hashtextextended(
           least($1::text,$2::text)||greatest($1::text,$2::text),17))",
    )
    .bind(who)
    .bind(peer)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub(super) async fn lock_offer(tx: &mut Tx<'_>, who: &str, id: &str) -> Result<(), Fail> {
    let peer = sqlx::query_scalar::<_, String>(
        "SELECT provider::text FROM referral_offers WHERE id::text=$1",
    )
    .bind(id)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)?;
    lock_pair(tx, who, &peer).await
}

async fn signal(tx: &mut Tx<'_>, id: &str) -> Result<(), Fail> {
    sqlx::query("SELECT pg_notify('b4r_referrals',$1)")
        .bind(id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

async fn progress(tx: &mut Tx<'_>, who: &str, id: &str, v: &Value) -> Result<String, Fail> {
    let stage = v["stage"].as_str().ok_or_else(bad)?;
    if !matches!(
        stage,
        "Referred"
            | "Applied"
            | "Interviewing"
            | "Offer received"
            | "Hired"
            | "Not proceeding"
            | "Clear"
    ) {
        return Err(bad());
    }
    let current = sqlx::query_as::<_, (String, Option<String>)>(
        r#"
        SELECT t.id::text,p.revision::text FROM referral_threads t
        JOIN referral_offers o ON t.offer=o.id
        JOIN people a ON a.id=t.seeker JOIN people b ON b.id=o.provider
        LEFT JOIN referral_progress p ON p.thread=t.id AND p.owner_id=$1::uuid
        WHERE t.id::text=$2 AND t.seeker_ok AND t.provider_ok
          AND $1::uuid IN (t.seeker,o.provider) AND NOT referral_blocked(t.seeker,o.provider)
          AND least(a.joined,b.joined)>now()-interval '7 days' FOR UPDATE OF t"#,
    )
    .bind(who)
    .bind(id)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)?;
    if current.1.as_deref() != v["revision"].as_str() {
        return Err(conflict());
    }
    if stage == "Clear" {
        if current.1.is_none() {
            return Err(conflict());
        }
        sqlx::query("DELETE FROM referral_progress WHERE thread=$1::uuid AND owner_id=$2::uuid")
            .bind(id)
            .bind(who)
            .execute(&mut **tx)
            .await?;
    } else {
        sqlx::query(r#"INSERT INTO referral_progress(thread,owner_id,stage) VALUES($1::uuid,$2::uuid,$3)
             ON CONFLICT(thread,owner_id) DO UPDATE SET stage=excluded.stage,changed=now(),revision=gen_random_uuid()"#)
            .bind(id).bind(who).bind(stage).execute(&mut **tx).await?;
    }
    signal(tx, who).await?;
    Ok(current.0)
}

pub(super) async fn action(
    tx: &mut Tx<'_>,
    who: &str,
    op: &str,
    id: &str,
    v: &Value,
) -> Result<String, Fail> {
    if op == "referral_progress" {
        return progress(tx, who, id, v).await;
    }
    if op == "unblock_referral" {
        let peer=sqlx::query_scalar::<_,String>(
            "DELETE FROM referral_blocks WHERE owner_id=$1::uuid AND id::text=$2 RETURNING peer::text")
            .bind(who).bind(id).fetch_optional(&mut **tx).await?.ok_or_else(conflict)?;
        signal(tx, who).await?;
        signal(tx, &peer).await?;
        return Ok(id.to_owned());
    }
    // The authenticated context determines the other party. Reject direct
    // account identifiers and unrelated, expired or already hidden records.
    if v.get("peer").is_some() || v.get("subject").is_some() {
        return Err(bad());
    }
    let scope = match v["scope"].as_str() {
        Some(s @ ("thread" | "offer")) => s,
        _ => return Err(bad()),
    };
    let (peer, job) = sqlx::query_as::<_, (String, String)>(
        r#"
        WITH context AS (
            SELECT CASE WHEN o.provider=$1::uuid THEN t.seeker ELSE o.provider END peer,o.job
              FROM referral_threads t JOIN referral_offers o ON o.id=t.offer
              WHERE $3='thread' AND t.id::text=$2 AND $1::uuid IN (t.seeker,o.provider)
            UNION ALL
            SELECT o.provider,o.job FROM referral_inventory o
              WHERE $3='offer' AND o.id::text=$2 AND o.provider<>$1::uuid AND o.available
        )
        SELECT c.peer::text,c.job FROM context c JOIN people p ON p.id=c.peer
          WHERE p.joined>now()-interval '7 days' AND p.notice='demo-v2' AND NOT p.referral_hold
          AND NOT referral_blocked($1::uuid,c.peer)"#,
    )
    .bind(who)
    .bind(id)
    .bind(scope)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)?;
    lock_pair(tx, who, &peer).await?;
    let blocked = sqlx::query_scalar::<_, bool>("SELECT referral_blocked($1::uuid,$2::uuid)")
        .bind(who)
        .bind(&peer)
        .fetch_one(&mut **tx)
        .await?;
    if blocked {
        return Err(conflict());
    }
    let mut receipt = None;
    if op == "report_referral" {
        let reason = v["reason"].as_str().ok_or_else(bad)?;
        if !matches!(
            reason,
            "Spam"
                | "Harassment"
                | "Request for payment"
                | "Impersonation"
                | "Privacy concern"
                | "Misleading listing"
                | "Other"
        ) {
            return Err(bad());
        }
        let detail = match v.get("detail") {
            None | Some(Value::Null) => None,
            Some(Value::String(s)) if s.trim().is_empty() => None,
            Some(Value::String(s))
                if s.chars().count() <= 350 && !s.chars().any(char::is_control) =>
            {
                Some(s.trim())
            }
            _ => return Err(bad()),
        };
        receipt = sqlx::query_scalar::<_, String>(
            "INSERT INTO referral_reports(reporter,subject,job,reason,detail)
             VALUES($1::uuid,$2::uuid,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id::text",
        )
        .bind(who)
        .bind(&peer)
        .bind(&job)
        .bind(reason)
        .bind(detail)
        .fetch_optional(&mut **tx)
        .await?;
        if receipt.is_none() {
            return Err(Fail(StatusCode::CONFLICT,"You already have a pending report for this member. Use Block member to end contact."));
        }
    }
    if op == "block_referral" || v["block"] == true {
        let block=sqlx::query_scalar::<_,String>(
            "INSERT INTO referral_blocks(owner_id,peer,job) VALUES($1::uuid,$2::uuid,$3) RETURNING id::text")
            .bind(who).bind(&peer).bind(job).fetch_one(&mut **tx).await?;
        sqlx::query("DELETE FROM referral_threads t USING referral_offers o WHERE t.offer=o.id
            AND ((t.seeker=$1::uuid AND o.provider=$2::uuid) OR (t.seeker=$2::uuid AND o.provider=$1::uuid))")
            .bind(who).bind(&peer).execute(&mut **tx).await?;
        signal(tx, &peer).await?;
        receipt.get_or_insert(block);
    }
    signal(tx, who).await?;
    receipt.ok_or_else(bad)
}
