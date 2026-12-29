// Ephemeral, single-instance rendezvous. Only validated task and referral codes
// are exchanged. Formal requests require the existing approval endpoints.
use super::*;
use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};

struct Seat {
    member: String,
    session: String,
    seen: Instant,
    arrived: bool,
}
#[derive(Default)]
struct Room {
    host: Option<Seat>,
    guest: Option<Seat>,
    bid: Option<u64>,
    counter: Option<u64>,
    decision: Option<bool>,
    proposal: Option<String>,
    response: Option<String>,
}
impl Room {
    fn expire(&mut self) {
        for seat in [&mut self.host, &mut self.guest] {
            if seat
                .as_ref()
                .is_some_and(|s| s.seen.elapsed() > Duration::from_secs(15))
            {
                *seat = None;
            }
        }
        if self.host.is_none() || self.guest.is_none() {
            self.bid = None;
            self.counter = None;
            self.decision = None;
            self.proposal = None;
            self.response = None;
        }
    }
}
static ROOMS: LazyLock<Mutex<HashMap<String, Room>>> = LazyLock::new(Default::default);

pub(super) async fn exchange(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Json(v): Json<Value>,
) -> Result<Json<Value>, Fail> {
    guard(&h)?;
    let who = api::identity(&pool, &h).await?;
    if who.is_empty() || v["confirm"] != true {
        return Err(bad());
    }
    let uuid = |k: &str| {
        v[k].as_str()
            .filter(|x| {
                x.len() == 36
                    && x.bytes().enumerate().all(|(i, b)| {
                        if matches!(i, 8 | 13 | 18 | 23) {
                            b == b'-'
                        } else {
                            b.is_ascii_hexdigit()
                        }
                    })
            })
            .map(str::to_owned)
            .ok_or_else(bad)
    };
    let id = uuid("id")?;
    let session = uuid("session")?;
    let kind = v["kind"].as_str().ok_or_else(bad)?;
    let sql = match kind {
        "referral" => {
            r#"SELECT o.provider=$1::uuid, o.topic, o.skill FROM referral_inventory o
           JOIN people a ON a.id=o.provider JOIN people b ON b.id=$1::uuid
           WHERE o.id=$2::uuid AND o.available AND o.listing_key IS NOT NULL
           AND EXISTS(SELECT 1 FROM referral_attestations v WHERE v.offer=o.id
            AND v.provider=o.provider AND v.listing=o.job AND v.expires>now())
           AND NOT a.referral_hold AND NOT b.referral_hold
           AND a.joined>now()-interval '7 days' AND NOT referral_blocked(a.id,b.id)
           AND (o.provider=b.id OR (NOT EXISTS(SELECT 1 FROM referral_threads t WHERE t.offer=o.id AND t.seeker=b.id)
            AND EXISTS(SELECT 1 FROM agent_preferences p JOIN agent_capabilities c USING(owner_id)
             WHERE p.owner_id=b.id AND c.enabled AND p.allow_referrals AND NOT p.paused AND c.skill=o.skill
             AND c.years BETWEEN greatest(o.minimum,o.min_years) AND coalesce(o.max_years,80)
             AND position(lower(p.interest) in lower(o.job))>0)))"#
        }
        "team" => {
            r#"SELECT p.owner_id=$1::uuid, NULL::text, p.skill FROM projects p JOIN people a ON p.owner_id=a.id
          WHERE p.id=$2::uuid AND p.stage='open' AND a.joined>now()-interval '7 days'
          AND NOT referral_blocked(a.id,$1::uuid)
          AND (p.owner_id=$1::uuid OR (NOT EXISTS(SELECT 1 FROM requests r WHERE r.project_id=p.id AND r.applicant=$1::uuid)
          AND EXISTS(SELECT 1 FROM agent_preferences m JOIN agent_capabilities c USING(owner_id)
            WHERE m.owner_id=$1::uuid AND NOT m.paused AND c.enabled AND lower(c.skill)=lower(p.skill))))"#
        }
        _ => return Err(bad()),
    };
    let mut tx = pool.begin().await?;
    auth::guard_write(&mut tx, &who, &h, false).await?;
    let (host, topic, skill) = sqlx::query_as::<_, (bool, Option<String>, String)>(sql)
        .bind(&who)
        .bind(&id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(conflict)?;
    // Only expose eligibility for the advertised task. Never return the
    // applicant's project, years, private evidence or other enabled skills.
    let independent = if !host && kind == "team" {
        sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM agent_capabilities WHERE owner_id=$1::uuid AND enabled AND lower(skill)=lower($2) AND years>=1)")
            .bind(&who).bind(&skill).fetch_one(&mut *tx).await?
    } else {
        false
    };
    tx.commit().await?;
    let mut rooms = ROOMS.lock().map_err(|_| conflict())?;
    rooms.retain(|_, room| {
        room.expire();
        room.host.is_some() || room.guest.is_some()
    });
    let key = format!("{kind}/{id}");
    if !rooms.contains_key(&key) && rooms.len() >= 512 {
        return Err(conflict());
    }
    let room = rooms.entry(key).or_default();
    let seat = if host {
        &mut room.host
    } else {
        &mut room.guest
    };
    if seat
        .as_ref()
        .is_some_and(|s| s.member != who || s.session != session)
    {
        return Err(conflict());
    }
    if v["leave"] == true {
        *seat = None;
        room.expire();
        return Ok(Json(json!({"closed":true})));
    }
    *seat = Some(Seat {
        member: who,
        session,
        seen: Instant::now(),
        arrived: v["arrived"] == true,
    });
    let peer = if host { &room.guest } else { &room.host };
    let present = peer.is_some();
    let ready = peer.as_ref().is_some_and(|s| s.arrived) && v["arrived"] == true;
    if ready {
        let term = v["term"].as_str().unwrap_or_default();
        let valid = match (kind, term) {
            ("referral", "introduction") => !host || topic.is_none(),
            ("referral", "screening") => topic.is_some(),
            ("team", "pair") => true,
            ("team", "owner") => host || independent,
            (_, "decline") => host,
            _ => false,
        };
        if let Some(hours) = v["hours"].as_u64().filter(|n| [12, 24, 48, 72].contains(n)) {
            if valid && !host && room.bid.is_none() {
                room.bid = Some(hours);
                room.proposal = Some(term.to_owned());
            } else if valid
                && host
                && room.bid.is_some()
                && room.counter.is_none()
                && v["bid"] == json!(room.bid)
                && v["proposal"] == json!(room.proposal)
            {
                room.counter = Some(hours);
                room.response = Some(term.to_owned());
            }
        }
        if !host
            && room.counter.is_some()
            && room.decision.is_none()
            && v["counter"] == json!(room.counter)
            && v["response"] == json!(room.response)
        {
            if let Some(accept) = v["accept"].as_bool() {
                room.decision = Some(
                    accept
                        && room.response.as_deref() != Some("decline")
                        && (room.response.as_deref() != Some("owner") || independent),
                );
            }
        }
    }
    Ok(Json(
        json!({"host":host,"present":present,"ready":ready,"bid":room.bid,
        "skill":skill,"topic":topic,"independent":independent,
        "proposal":room.proposal,"response":room.response,
        "counter":room.counter,"decision":room.decision}),
    ))
}
