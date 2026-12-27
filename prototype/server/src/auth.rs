use super::*;
use axum::Extension;
use serde::{Deserialize, Serialize};
use std::{sync::Arc, time::Duration};
use webauthn_rs::prelude::*;

type Tx<'a> = sqlx::Transaction<'a, sqlx::Postgres>;
const TTL: Duration = Duration::from_secs(120);
pub(super) struct Auth {
    web: Webauthn,
}
#[derive(Serialize, Deserialize)]
enum Flow {
    Register(Session, String, PasskeyRegistration),
    Verify(Option<Session>, DiscoverableAuthentication),
}
pub(super) fn setup() -> Result<Arc<Auth>, Box<dyn std::error::Error>> {
    let rp = if hosted(){Url::parse(&origin())?}else{Url::parse(&format!("http://localhost:{}", port()))?};
    let web = WebauthnBuilder::new(rp.host_str().ok_or("Missing passkey host")?, &rp)?
        .rp_name("Build4Real demo")
        .timeout(TTL)
        .build()?;
    Ok(Arc::new(Auth { web }))
}
fn invalid() -> Fail {
    Fail(
        StatusCode::UNAUTHORIZED,
        "Passkey check failed or expired. Start again.",
    )
}
fn verify_first() -> Fail {
    Fail(
        StatusCode::PRECONDITION_REQUIRED,
        "Verify your passkey again before this change.",
    )
}
fn limit() -> Fail {
    Fail(
        StatusCode::TOO_MANY_REQUESTS,
        "Too many passkey requests. Try again in a minute.",
    )
}
fn cookie<'a>(h: &'a HeaderMap, name: &str) -> Option<&'a str> {
    let mut list = h
        .get_all("cookie")
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|v| v.trim().strip_prefix(name));
    let value = list.next()?;
    if list.next().is_some() || value.len() > 100 || value.is_empty() {
        None
    } else {
        Some(value)
    }
}
pub(super) fn device(h: &HeaderMap) -> String {
    let ua = h
        .get("user-agent")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let browser = if ua.contains("Edg/") {
        "Edge"
    } else if ua.contains("Firefox/") {
        "Firefox"
    } else if ua.contains("Chrome/") {
        "Chrome"
    } else if ua.contains("Safari/") {
        "Safari"
    } else {
        "Browser"
    };
    let os = if ua.contains("Windows") {
        "Windows"
    } else if ua.contains("Android") {
        "Android"
    } else if ua.contains("iPhone") || ua.contains("iPad") {
        "iOS"
    } else if ua.contains("Macintosh") {
        "macOS"
    } else if ua.contains("Linux") {
        "Linux"
    } else {
        "device"
    };
    format!("{browser} on {os}")
}
#[derive(PartialEq, Eq, Serialize, Deserialize)]
pub(super) struct Session {
    pub owner: String,
    id: String,
}
pub(super) async fn session(pool: &PgPool, h: &HeaderMap) -> Result<Option<Session>, Fail> {
    let Some(token) = cookie(h, "b4r_session=") else {
        return Ok(None);
    };
    let row = sqlx::query_as::<_, (String, String)>(
        "SELECT s.owner_id::text,s.id::text
        FROM account_sessions s JOIN people p ON p.id=s.owner_id
        WHERE s.session_hash=sha256(convert_to($1,'UTF8')) AND s.expires>now()
        AND p.joined>now()-interval '7 days' AND (s.key_id IS NOT NULL OR NOT EXISTS
           (SELECT 1 FROM account_passkeys k WHERE k.owner_id=s.owner_id))",
    )
    .bind(token)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|(owner, id)| Session { owner, id }))
}
async fn lock_owner(tx: &mut Tx<'_>, who: &str) -> Result<(), Fail> {
    sqlx::query_scalar::<_, String>(
        "SELECT id::text FROM people WHERE id=$1::uuid
      AND joined>now()-interval '7 days' FOR NO KEY UPDATE",
    )
    .bind(who)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(invalid)?;
    Ok(())
}
// Serialize writes with logout and revocation, including requests queued
// before a session was removed. Sensitive operations require recent UV.
pub(super) async fn guard_write(
    tx: &mut Tx<'_>,
    who: &str,
    h: &HeaderMap,
    sensitive: bool,
) -> Result<(), Fail> {
    lock_owner(tx, who).await?;
    let token = cookie(h, "b4r_session=").ok_or_else(invalid)?;
    let (fresh,key)=sqlx::query_as::<_,(bool,bool)>("SELECT issued>clock_timestamp()-interval '5 minutes',key_id IS NOT NULL
      FROM account_sessions WHERE session_hash=sha256(convert_to($1,'UTF8')) AND owner_id=$2::uuid AND expires>clock_timestamp()")
        .bind(token).bind(who).fetch_optional(&mut **tx).await?.ok_or_else(invalid)?;
    if sensitive && key && !fresh {
        return Err(verify_first());
    }
    Ok(())
}
pub(super) async fn status(State(pool): State<PgPool>, h: HeaderMap) -> Result<Json<Value>, Fail> {
    let Some(current) = session(&pool, &h).await? else {
        return Ok(Json(json!({"signedIn":false})));
    };
    let snap=sqlx::query_scalar::<_,Value>(r#"SELECT jsonb_build_object(
      'signedIn',true,'expires',p.joined+interval '7 days','protected',s.key_id IS NOT NULL,
      'session',s.id,'sessionExpires',s.expires,'fresh',s.issued>now()-interval '5 minutes',
      'keys',coalesce((SELECT jsonb_agg(jsonb_build_object('id',k.id,'label',k.label,'added',k.added,'used',k.last_used,'current',k.id=s.key_id)
            ORDER BY k.added) FROM account_passkeys k WHERE k.owner_id=p.id),'[]'),
      'sessions',(SELECT jsonb_agg(jsonb_build_object('id',x.id,'device',x.device,'issued',x.issued,
            'expires',x.expires,'current',x.id=s.id,'key',k.label) ORDER BY x.id=s.id DESC,x.issued DESC)
            FROM account_sessions x LEFT JOIN account_passkeys k ON k.id=x.key_id
            WHERE x.owner_id=p.id AND x.expires>now()))
        FROM people p JOIN account_sessions s ON s.owner_id=p.id WHERE p.id=$1::uuid AND s.id=$2::uuid AND s.expires>now()"#)
        .bind(&current.owner).bind(current.id).fetch_optional(&pool).await?.ok_or_else(invalid)?;
    Ok(Json(snap))
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Begin {
    op: String,
    confirm: bool,
    label: Option<String>,
}
async fn reserve_start(pool: &PgPool) -> Result<(), Fail> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext('build4real:auth-start-capacity'))")
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM auth_start_attempts WHERE created<=now()-interval '1 minute'")
        .execute(&mut *tx)
        .await?;
    let attempts = sqlx::query_scalar::<_, i64>(
        "SELECT count(*) FROM auth_start_attempts WHERE created>now()-interval '1 minute'",
    )
    .fetch_one(&mut *tx)
    .await?;
    if attempts >= 60 {
        return Err(limit());
    }
    sqlx::query("INSERT INTO auth_start_attempts DEFAULT VALUES")
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}
pub(super) async fn begin(
    State(pool): State<PgPool>,
    Extension(auth): Extension<Arc<Auth>>,
    h: HeaderMap,
    Json(input): Json<Begin>,
) -> Result<Response, Fail> {
    guard(&h)?;
    if !input.confirm {
        return Err(bad());
    }
    reserve_start(&pool).await?;
    let current = session(&pool, &h).await?;
    let (public, flow) = match (input.op.as_str(), current, input.label) {
        ("register", Some(s), Some(name)) => {
            let label = name.trim();
            if label.is_empty() || label.chars().count() > 48 || label.chars().any(char::is_control)
            {
                return Err(bad());
            }
            let mut tx = pool.begin().await?;
            guard_write(&mut tx, &s.owner, &h, true).await?;
            let id = Uuid::parse_str(&s.owner).map_err(|_| invalid())?;
            let alias = sqlx::query_scalar::<_, String>(
                "SELECT alias FROM people WHERE id=$1::uuid AND notice='demo-v2'",
            )
            .bind(&s.owner)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(invalid)?;
            let keys = sqlx::query_scalar::<_, Vec<u8>>(
                "SELECT credential_id FROM account_passkeys WHERE owner_id=$1::uuid",
            )
            .bind(&s.owner)
            .fetch_all(&mut *tx)
            .await?;
            if keys.len() >= 4 {
                return Err(conflict());
            }
            tx.commit().await?;
            let (options, state) = auth
                .web
                .start_passkey_registration(id, &alias, &alias, Some(keys))
                .map_err(|_| invalid())?;
            let mut options = serde_json::to_value(options).map_err(|_| bad())?;
            let pk = &mut options["publicKey"];
            // This service only offers discoverable, verified credentials.
            pk["authenticatorSelection"]["residentKey"] = json!("required");
            pk["authenticatorSelection"]["requireResidentKey"] = json!(true);
            pk["authenticatorSelection"]["userVerification"] = json!("required");
            (pk.take(), Flow::Register(s, label.to_owned(), state))
        }
        ("login", None, None) | ("verify", Some(_), None) => {
            let (options, state) = auth
                .web
                .start_discoverable_authentication()
                .map_err(|_| invalid())?;
            let mut options = serde_json::to_value(options).map_err(|_| bad())?;
            let owner = if input.op == "verify" {
                Some(session(&pool, &h).await?.ok_or_else(invalid)?)
            } else {
                None
            };
            (options["publicKey"].take(), Flow::Verify(owner, state))
        }
        _ => return Err(conflict()),
    };
    let code = sqlx::query_scalar::<_, String>("SELECT gen_random_uuid()::text")
        .fetch_one(&pool)
        .await?;
    let state = serde_json::to_value(&flow).map_err(|_| invalid())?;
    let flow_owner = match &flow {
        Flow::Register(session, _, _) | Flow::Verify(Some(session), _) => {
            Some(session.owner.clone())
        }
        Flow::Verify(None, _) => None,
    };
    let mut tx = pool.begin().await?;
    // Keep capacity and replacement atomic across app replicas. Ceremony state
    // stays server-side; the browser receives only a random lookup token.
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext('build4real:auth-flow-capacity'))")
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM auth_flows WHERE expires<=now()")
        .execute(&mut *tx)
        .await?;
    if let Some(old) = cookie(&h, "b4r_flow=") {
        sqlx::query("DELETE FROM auth_flows WHERE flow_hash=sha256(convert_to($1,'UTF8'))")
            .bind(old)
            .execute(&mut *tx)
            .await?;
    }
    let pending = sqlx::query_scalar::<_, i64>(
        "SELECT count(*) FROM auth_flows WHERE expires>now()",
    )
        .fetch_one(&mut *tx)
        .await?;
    if pending >= 128 {
        return Err(limit());
    }
    sqlx::query(
        "INSERT INTO auth_flows(flow_hash,state,expires,owner_id)
         VALUES (sha256(convert_to($1,'UTF8')),$2,now()+interval '120 seconds',$3::uuid)",
    )
    .bind(&code)
    .bind(state)
    .bind(flow_owner)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok((
        [(
            "set-cookie",
            format!("b4r_flow={code}; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=120"),
        )],
        Json(json!({"publicKey":public})),
    )
        .into_response())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Finish {
    credential: Value,
}
fn session_response(token: &str, seconds: u32) -> Response {
    (
        axum::response::AppendHeaders([
            (
                "set-cookie",
                format!(
                    "b4r_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={seconds}"
                ),
            ),
            (
                "set-cookie",
                "b4r_flow=; HttpOnly; SameSite=Strict; Path=/api/auth; Max-Age=0".to_owned(),
            ),
        ]),
        Json(json!({"ok":true})),
    )
        .into_response()
}
pub(super) async fn finish(
    State(pool): State<PgPool>,
    Extension(auth): Extension<Arc<Auth>>,
    h: HeaderMap,
    Json(input): Json<Finish>,
) -> Result<Response, Fail> {
    guard(&h)?;
    let code = cookie(&h, "b4r_flow=").ok_or_else(invalid)?;
    let stored = sqlx::query_scalar::<_, Value>(
        "DELETE FROM auth_flows
         WHERE flow_hash=sha256(convert_to($1,'UTF8')) AND expires>now()
         RETURNING state",
    )
    .bind(code)
    .fetch_optional(&pool)
    .await?
    .ok_or_else(invalid)?;
    let flow = serde_json::from_value::<Flow>(stored).map_err(|_| invalid())?;
    let current = session(&pool, &h).await?;
    let mut tx = pool.begin().await?;
    let (owner, key) = match flow {
        Flow::Register(expected, label, state) => {
            if current.as_ref() != Some(&expected)
                || input
                    .credential
                    .pointer("/clientExtensionResults/credProps/rk")
                    == Some(&Value::Bool(false))
            {
                return Err(invalid());
            }
            guard_write(&mut tx, &expected.owner, &h, true).await?;
            let cred = serde_json::from_value::<RegisterPublicKeyCredential>(input.credential)
                .map_err(|_| invalid())?;
            let pass = auth
                .web
                .finish_passkey_registration(&cred, &state)
                .map_err(|_| invalid())?;
            let id=sqlx::query_scalar::<_,String>("INSERT INTO account_passkeys(owner_id,credential_id,passkey,label)
              SELECT $1::uuid,$2,$3,$4 WHERE (SELECT count(*) FROM account_passkeys WHERE owner_id=$1::uuid)<4
              ON CONFLICT DO NOTHING RETURNING id::text")
              .bind(&expected.owner).bind(pass.cred_id()).bind(serde_json::to_value(&pass).map_err(|_|invalid())?).bind(label)
              .fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
            (expected.owner, id)
        }
        Flow::Verify(expected, state) => {
            if expected != current {
                return Err(invalid());
            }
            let cred = serde_json::from_value::<PublicKeyCredential>(input.credential)
                .map_err(|_| invalid())?;
            let (uid, cid) = auth
                .web
                .identify_discoverable_authentication(&cred)
                .map_err(|_| invalid())?;
            let owner = uid.to_string();
            if let Some(s) = expected {
                if s.owner != owner {
                    return Err(invalid());
                }
                guard_write(&mut tx, &owner, &h, false).await?;
            } else {
                lock_owner(&mut tx, &owner).await?;
            }
            let (id, stored) = sqlx::query_as::<_, (String, Value)>(
                "SELECT id::text,passkey FROM account_passkeys
                WHERE owner_id=$1::uuid AND credential_id=$2 FOR UPDATE",
            )
            .bind(&owner)
            .bind(cid)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(invalid)?;
            let mut pass = serde_json::from_value::<Passkey>(stored).map_err(|_| invalid())?;
            let result = auth
                .web
                .finish_discoverable_authentication_v2(&cred, state, &pass)
                .map_err(|_| invalid())?;
            if !result.user_verified() || pass.update_credential(&result).is_none() {
                return Err(invalid());
            }
            sqlx::query("UPDATE account_passkeys SET passkey=$1,last_used=now() WHERE id=$2::uuid AND owner_id=$3::uuid")
                .bind(serde_json::to_value(&pass).map_err(|_|invalid())?).bind(&id).bind(&owner).execute(&mut *tx).await?;
            (owner, id)
        }
    };
    // Revoke the browser's old token and any bootstrap session atomically.
    sqlx::query(
        "DELETE FROM account_sessions WHERE owner_id=$1::uuid AND
        (id=$2::uuid OR key_id IS NULL OR expires<=now())",
    )
    .bind(&owner)
    .bind(current.map(|s| s.id))
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "DELETE FROM account_sessions WHERE owner_id=$1::uuid AND id IN
        (SELECT id FROM account_sessions WHERE owner_id=$1::uuid ORDER BY issued DESC,id OFFSET 4)",
    )
    .bind(&owner)
    .execute(&mut *tx)
    .await?;
    let token =
        sqlx::query_scalar::<_, String>("SELECT gen_random_uuid()::text||gen_random_uuid()::text")
            .fetch_one(&mut *tx)
            .await?;
    sqlx::query("INSERT INTO account_sessions(owner_id,session_hash,key_id,device,expires)
      SELECT id,sha256(convert_to($2,'UTF8')),$3::uuid,$4,least(now()+interval '12 hours',joined+interval '7 days')
      FROM people WHERE id=$1::uuid").bind(&owner).bind(&token).bind(key).bind(device(&h)).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(session_response(&token, 43200))
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Manage {
    op: String,
    confirm: bool,
    id: Option<String>,
}
pub(super) async fn manage(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Json(input): Json<Manage>,
) -> Result<Response, Fail> {
    guard(&h)?;
    if !input.confirm {
        return Err(bad());
    }
    let current = session(&pool, &h).await?.ok_or_else(invalid)?;
    let mut tx = pool.begin().await?;
    guard_write(&mut tx, &current.owner, &h, input.op != "logout").await?;
    let id = input
        .id
        .map(|id| {
            Uuid::parse_str(&id)
                .map(|v| v.to_string())
                .map_err(|_| bad())
        })
        .transpose()?;
    let statement = match (input.op.as_str(), id.is_some()) {
        ("logout", false) => "DELETE FROM account_sessions WHERE owner_id=$1::uuid AND id=$2::uuid",
        ("end_others", false) => {
            "DELETE FROM account_sessions WHERE owner_id=$1::uuid AND id<>$2::uuid"
        }
        ("end_session", true) => {
            "DELETE FROM account_sessions WHERE owner_id=$1::uuid AND id<>$2::uuid AND id=$3::uuid"
        }
        ("remove_key", true) => {
            "DELETE FROM account_passkeys WHERE owner_id=$1::uuid AND id=$3::uuid
           AND id<>(SELECT key_id FROM account_sessions WHERE owner_id=$1::uuid AND id=$2::uuid)"
        }
        _ => return Err(bad()),
    };
    let mut q = sqlx::query(statement).bind(&current.owner).bind(current.id);
    if let Some(id) = id {
        q = q.bind(id)
    }
    if q.execute(&mut *tx).await?.rows_affected() == 0 {
        return Err(conflict());
    }
    tx.commit().await?;
    if input.op == "logout" {
        Ok(session_response("", 0))
    } else {
        Ok(Json(json!({"ok":true})).into_response())
    }
}
