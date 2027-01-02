use super::*;
#[cfg(test)]
#[path = "telegram_tests.rs"]
mod tests;
use axum::{
    extract::{Path, Query},
    Extension,
};
use ring::{
    aead, hmac,
    rand::{SecureRandom, SystemRandom},
};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};

type Tx<'a> = sqlx::Transaction<'a, sqlx::Postgres>;
type Reply = Result<Json<Value>, Fail>;

struct Bot {
    manager: String,
    name: String,
    origin: String,
    secret: String,
    key: Vec<u8>,
    client: reqwest::Client,
    ready: AtomicBool,
    manages_bots: AtomicBool,
    #[cfg(test)]
    fixture: Option<String>,
}
type Config = Option<Arc<Bot>>;

pub(super) fn routes(pool: PgPool) -> Router<PgPool> {
    let cfg = Bot::load().map(Arc::new);
    if let Some(bot) = cfg.clone() {
        tokio::spawn(worker(pool, bot));
    }
    Router::new()
        .route("/api/agents/events", get(events))
        .route("/api/telegram/status", get(status))
        .route("/api/telegram/webhook/{endpoint}", post(webhook))
        .route("/api/telegram/{action}", post(change))
        .layer(Extension(cfg))
}
fn unavailable() -> Fail {
    Fail(
        StatusCode::SERVICE_UNAVAILABLE,
        "Telegram unavailable. Your web workspace still works.",
    )
}
fn denied() -> Fail {
    Fail(StatusCode::FORBIDDEN, "Telegram authorization failed.")
}
fn random<const N: usize>() -> Result<[u8; N], Fail> {
    let mut bytes = [0; N];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| unavailable())?;
    Ok(bytes)
}
fn valid_name(name: &str) -> bool {
    (5..=32).contains(&name.len())
        && name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
        && name.to_ascii_lowercase().ends_with("bot")
}
fn token_id(t: &str) -> Option<i64> {
    let (id, key) = t.split_once(':')?;
    if key.len() < 20
        || !key
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
    {
        return None;
    }
    id.parse().ok().filter(|i| *i > 0)
}
fn mode(v: &Value) -> Result<&str, Fail> {
    v["mode"]
        .as_str()
        .filter(|s| matches!(*s, "live" | "approval" | "summary" | "silent"))
        .ok_or_else(bad)
}
fn private_actor(v: &Value) -> Option<i64> {
    let id = v["from"]["id"].as_i64()?;
    (id > 0
        && v["from"]["is_bot"] == false
        && v["chat"]["type"] == "private"
        && v["chat"]["id"] == id)
        .then_some(id)
}
impl Bot {
    fn load() -> Option<Self> {
        let env = |s| std::env::var(s).ok();
        if env("TELEGRAM_ENABLED").as_deref() != Some("1") {
            return None;
        }
        let manager = env("TELEGRAM_MANAGER_BOT_TOKEN")?;
        let name = env("TELEGRAM_MANAGER_BOT_USERNAME")?;
        let origin = env("TELEGRAM_PUBLIC_BASE_URL")?;
        let secret = env("TELEGRAM_WEBHOOK_SECRET")?;
        let key = hex::decode(env("TELEGRAM_TOKEN_ENCRYPTION_KEY")?).ok()?;
        token_id(&manager)?;
        if !valid_name(&name)
            || !hosted()
            || origin != format!("https://{}", public_host())
            || key.len() != 32
            || secret.len() != 64
            || !secret.bytes().all(|c| c.is_ascii_hexdigit())
        {
            return None;
        }
        Some(Self {
            manager,
            name,
            origin,
            secret,
            key,
            client: reqwest::Client::builder()
                .timeout(Duration::from_secs(5))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .ok()?,
            ready: AtomicBool::new(false),
            manages_bots: AtomicBool::new(false),
            #[cfg(test)]
            fixture: None,
        })
    }
    fn hook(&self, id: &str) -> String {
        let key = hmac::Key::new(hmac::HMAC_SHA256, self.secret.as_bytes());
        hex::encode(hmac::sign(&key, id.as_bytes()).as_ref())
    }
    fn verify(&self, id: &str, h: &HeaderMap) -> Result<(), Fail> {
        let signature = h
            .get("x-telegram-bot-api-secret-token")
            .and_then(|x| hex::decode(x.as_bytes()).ok())
            .ok_or_else(denied)?;
        let key = hmac::Key::new(hmac::HMAC_SHA256, self.secret.as_bytes());
        hmac::verify(&key, id.as_bytes(), &signature).map_err(|_| denied())
    }
    fn cipher(&self) -> Result<aead::LessSafeKey, Fail> {
        Ok(aead::LessSafeKey::new(
            aead::UnboundKey::new(&aead::AES_256_GCM, &self.key).map_err(|_| unavailable())?,
        ))
    }
    fn seal(&self, id: &str, token: &str) -> Result<Vec<u8>, Fail> {
        let nonce = random::<12>()?;
        let mut bytes = token.as_bytes().to_vec();
        self.cipher()?
            .seal_in_place_append_tag(
                aead::Nonce::assume_unique_for_key(nonce),
                aead::Aad::from(id),
                &mut bytes,
            )
            .map_err(|_| unavailable())?;
        Ok([nonce.as_slice(), &bytes].concat())
    }
    fn open(&self, id: &str, bytes: &[u8]) -> Result<String, Fail> {
        let (nonce, body) = bytes.split_at_checked(12).ok_or_else(unavailable)?;
        let mut body = body.to_vec();
        let token = self
            .cipher()?
            .open_in_place(
                aead::Nonce::try_assume_unique_for_key(nonce).map_err(|_| unavailable())?,
                aead::Aad::from(id),
                &mut body,
            )
            .map_err(|_| unavailable())?;
        String::from_utf8(token.to_owned()).map_err(|_| unavailable())
    }
    async fn call(&self, token: &str, method: &str, args: Value) -> Result<Value, Fail> {
        // Never preserve a reqwest error (its URL includes the credential).
        let base = "https://api.telegram.org";
        #[cfg(test)]
        let base = self.fixture.as_deref().unwrap_or(base);
        let result = self
            .client
            .post(format!("{base}/bot{token}/{method}"))
            .json(&args)
            .send()
            .await
            .map_err(|_| unavailable())?
            .json::<Value>()
            .await
            .map_err(|_| unavailable())?;
        if result["ok"] == true {
            return Ok(result["result"].clone());
        }
        if matches!(result["error_code"].as_i64(), Some(401 | 403)) {
            return Err(denied());
        }
        Err(unavailable())
    }
    async fn register(&self, token: &str, id: &str, name: &str) -> Result<(), Fail> {
        let me = self.call(token, "getMe", json!({})).await?;
        if me["is_bot"] != true
            || me["id"].as_i64() != token_id(token)
            || !me["username"]
                .as_str()
                .is_some_and(|s| s.eq_ignore_ascii_case(name))
        {
            return Err(denied());
        }
        let mut updates = vec!["message", "callback_query"];
        if id == "manager" {
            let enabled = me["can_manage_bots"] == true;
            self.manages_bots.store(enabled, Ordering::Relaxed);
            if enabled {
                updates.push("managed_bot")
            }
        }
        self.call(token,"setMyCommands",json!({"commands":[
            {"command":"start","description":"Connect your workspace"},
            {"command":"status","description":"Check notification mode"},
            {"command":"activity","description":"Review activity in your browser"},
            {"command":"research","description":"Check current role matches"},
            {"command":"teams","description":"Find open projects matching your skills"},
            {"command":"referrals","description":"Review referral conversations"},
            {"command":"messages","description":"Open your private conversations"},
            {"command":"privacy","description":"Data controls and disconnection"},
            {"command":"help","description":"List commands"},
            {"command":"stop","description":"Mute notifications"}
        ]})).await?;
        self.call(token,"setWebhook",json!({"url":format!("{}/api/telegram/webhook/{id}",self.origin),"secret_token":self.hook(id),"allowed_updates":updates,"max_connections":2})).await?;
        Ok(())
    }
    async fn provision(
        &self,
        id: &str,
        bot: i64,
        name: &str,
        rotate: bool,
    ) -> Result<Vec<u8>, Fail> {
        let owner = json!({"user_id":bot});
        self.call(
            &self.manager,
            "setManagedBotAccessSettings",
            json!({"user_id":bot,"is_access_restricted":true,"added_user_ids":[]}),
        )
        .await?;
        let settings = self
            .call(&self.manager, "getManagedBotAccessSettings", owner.clone())
            .await?;
        if settings["is_access_restricted"] != true
            || settings["added_users"]
                .as_array()
                .is_some_and(|a| !a.is_empty())
        {
            return Err(denied());
        }
        let result = self
            .call(
                &self.manager,
                if rotate {
                    "replaceManagedBotToken"
                } else {
                    "getManagedBotToken"
                },
                owner,
            )
            .await?;
        let token = result
            .as_str()
            .filter(|s| token_id(s) == Some(bot))
            .ok_or_else(denied)?;
        self.register(token, id, name).await?;
        self.seal(id, token)
    }
    fn create_url(&self, id: &str) -> String {
        format!(
            "https://t.me/newbot/{}/B4R_{}Bot?name=Build4Real%20Agent",
            self.name,
            &id[..8]
        )
    }
}
async fn user(pool: &PgPool, h: &HeaderMap) -> Result<String, Fail> {
    auth::session(pool, h)
        .await?
        .map(|s| s.owner)
        .ok_or(Fail(StatusCode::UNAUTHORIZED, "Sign in to your workspace."))
}

#[derive(serde::Deserialize)]
struct Cursor {
    #[serde(default)]
    after: i64,
}
async fn events(State(pool): State<PgPool>, h: HeaderMap, Query(q): Query<Cursor>) -> Reply {
    let who = user(&pool, &h).await?;
    let rows=sqlx::query_scalar::<_,Value>(r#"
 SELECT jsonb_build_object('event_id',e.event_id,'schema_version','1.0','session_id',e.session_id,
 'authority','server','idempotency_key',e.event_id,
 'sequence',e.sequence,'timestamp',e.created,'event_type',e.event_type,'execution_mode','service',
 'source_agent_id',CASE WHEN incoming THEN 'peer' ELSE 'self' END,
 'target_agent_id',CASE WHEN incoming THEN 'self' ELSE 'peer' END,
 'visibility','participants','status','recorded','message',summary,'channel',channel,
 'requires_approval',approval AND NOT EXISTS (SELECT 1 FROM agent_events n WHERE n.session_id=e.session_id AND n.recipient=e.recipient AND n.sequence>e.sequence),
 'correlation_id',e.session_id,'delivery',CASE WHEN delivery='queued' AND connection IS NULL THEN 'off' ELSE delivery END)
 FROM agent_events e JOIN people p ON p.id=e.peer WHERE recipient=$1::uuid AND sequence>$2
 AND least(e.created,p.joined)>now()-interval '7 days' AND NOT referral_blocked(e.recipient,e.peer)
 ORDER BY sequence LIMIT 100"#).bind(who).bind(q.after).fetch_all(&pool).await?;
    Ok(Json(json!({"events":rows})))
}
async fn status(
    State(pool): State<PgPool>,
    Extension(cfg): Extension<Config>,
    h: HeaderMap,
) -> Reply {
    let who = user(&pool, &h).await?;
    let mut row=sqlx::query_scalar::<_,Value>("SELECT jsonb_build_object('id',id,'mode',mode,'kind',kind,'username',username,'connected',expires IS NULL,'pending',expires IS NOT NULL,'verify',verification IS NOT NULL,'active',active,'error',failure,'confirmed',actor IS NOT NULL AND verification IS NULL) FROM telegram_links WHERE owner_id=$1::uuid AND (expires IS NULL OR expires>now())")
 .bind(who).fetch_optional(&pool).await?.unwrap_or_else(||json!({"connected":false,"active":false,"pending":false,"mode":"silent","kind":null,"username":null}));
    row["managed_available"] = json!(cfg.as_ref().is_some_and(|c| c.manages_bots.load(Ordering::Relaxed)));
    if row["kind"] == "shared" && row["connected"] == true {
        let pending = sqlx::query_scalar::<_,String>(
            "SELECT encode(challenge,'hex') FROM telegram_links WHERE id=$1::uuid
             AND challenge IS NOT NULL AND changed>now()-interval '10 minutes'")
            .bind(row["id"].as_str()).fetch_optional(&pool).await?;
        if let (Some(bot), Some(nonce)) = (cfg.as_ref(), pending) {
            row["upgrade_url"] = json!(bot.create_url(&nonce));
        }
    }
    row["enabled"] = json!(cfg
        .as_ref()
        .is_some_and(|c| c.ready.load(Ordering::Relaxed)));
    row["team_updates_available"] = json!(row["enabled"] == true
        && sqlx::query_scalar::<_, bool>("SELECT EXISTS (
            SELECT FROM pg_catalog.pg_trigger WHERE tgrelid='public.updates'::regclass
              AND tgname='relay_team_update' AND tgenabled IN ('O','A')
        )").fetch_one(&pool).await?);
    row["url"] = if let Some(name) = row["username"].as_str() {
        json!(format!("https://t.me/{name}?start=welcome"))
    } else if row["confirmed"] == true && row["kind"] == "managed" {
        json!(cfg.map(|b| b.create_url(row["id"].as_str().unwrap_or_default())))
    } else {
        Value::Null
    };
    if let Some(o) = row.as_object_mut() {
        o.remove("id");
    }
    Ok(Json(row))
}
async fn change(
    State(pool): State<PgPool>,
    Extension(cfg): Extension<Config>,
    Path(action): Path<String>,
    h: HeaderMap,
    Json(v): Json<Value>,
) -> Reply {
    guard(&h)?;
    let who = user(&pool, &h).await?;
    let mut tx = pool.begin().await?;
    auth::guard_write(&mut tx, &who, &h, action != "disconnect").await?;
    let mut reply = json!({"ok":true});
    match action.as_str() {
        "upgrade" | "cancel-upgrade" => {
            let nonce = if action == "upgrade" {
                let bot = cfg.as_ref().filter(|b| b.ready.load(Ordering::Relaxed)
                    && b.manages_bots.load(Ordering::Relaxed)).ok_or_else(unavailable)?;
                let nonce = random::<16>()?;
                reply["url"] = json!(bot.create_url(&hex::encode(nonce)));
                Some(nonce.to_vec())
            } else { None };
            let updated = sqlx::query("UPDATE telegram_links SET challenge=$2,changed=now()
                WHERE owner_id=$1::uuid AND active AND kind='shared' AND expires IS NULL")
                .bind(&who).bind(nonce).execute(&mut *tx).await?;
            if updated.rows_affected()!=1 {return Err(conflict())}
        }
        "disconnect" => {
            let old = sqlx::query_as::<_, (String, Option<Vec<u8>>)>(
                "DELETE FROM telegram_links WHERE owner_id=$1::uuid RETURNING id::text,credential",
            )
            .bind(&who)
            .fetch_optional(&mut *tx)
            .await?;
            tx.commit().await?;
            if let (Some((id, Some(enc))), Some(bot)) = (old, cfg) {
                if let Ok(token) = bot.open(&id, &enc) {
                    reply["hook_removed"] = json!(bot
                        .call(
                            &token,
                            "deleteWebhook",
                            json!({"drop_pending_updates":true})
                        )
                        .await
                        .is_ok());
                }
            }
            return Ok(Json(reply));
        }
        "preferences" => {
            if sqlx::query(
                "UPDATE telegram_links SET mode=$2 WHERE owner_id=$1::uuid AND expires IS NULL",
            )
            .bind(&who)
            .bind(mode(&v)?)
            .execute(&mut *tx)
            .await?
            .rows_affected()
                != 1
            {
                return Err(conflict());
            }
            sqlx::query("UPDATE agent_events SET delivery='off' WHERE recipient=$1::uuid AND delivery='queued'").bind(&who).execute(&mut *tx).await?;
        }
        "connect" => {
            let bot = cfg
                .filter(|b| b.ready.load(Ordering::Relaxed))
                .ok_or_else(unavailable)?;
            let kind = v["kind"]
                .as_str()
                .filter(|s| matches!(*s, "managed" | "shared"))
                .ok_or_else(bad)?;
            if kind == "managed" && !bot.manages_bots.load(Ordering::Relaxed) {
                return Err(unavailable());
            }
            let challenge = hex::encode(random::<24>()?);
            sqlx::query("DELETE FROM telegram_links WHERE owner_id=$1::uuid AND expires IS NOT NULL AND changed<now()-interval '10 seconds'").bind(&who).execute(&mut *tx).await?;
            let n=sqlx::query("INSERT INTO telegram_links(owner_id,challenge,mode,kind) VALUES($1::uuid,sha256(convert_to($2,'UTF8')),$3,$4) ON CONFLICT DO NOTHING")
   .bind(&who).bind(&challenge).bind(mode(&v)?).bind(kind).execute(&mut *tx).await?;
            if n.rows_affected() != 1 {
                return Err(conflict());
            }
            reply["url"] = json!(format!("https://t.me/{}?start={challenge}", bot.name));
        }
        "confirm" => {
            let bot = cfg.ok_or_else(unavailable)?;
            let code = v["code"]
                .as_str()
                .filter(|s| s.len() == 8 && s.bytes().all(|b| b.is_ascii_hexdigit()))
                .ok_or_else(bad)?
                .to_ascii_lowercase();
            let (id,kind,valid)=sqlx::query_as::<_,(String,String,bool)>("UPDATE telegram_links SET attempts=attempts+1 WHERE owner_id=$1::uuid AND expires>now() AND verification IS NOT NULL AND attempts<5 RETURNING id::text,kind,verification=sha256(convert_to($2,'UTF8'))").bind(&who).bind(code).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
            if !valid {
                tx.commit().await?;
                return Err(denied());
            }
            sqlx::query("UPDATE telegram_links SET verification=NULL,username=CASE WHEN kind='shared' THEN $2 END,active=kind='shared',expires=CASE WHEN kind='managed' THEN expires END WHERE id=$1::uuid")
   .bind(&id).bind(&bot.name).execute(&mut *tx).await?;
            reply["url"] = json!(if kind == "managed" {
                bot.create_url(&id)
            } else {
                format!("https://t.me/{}?start=welcome", bot.name)
            });
        }
        "rotate" => {
            let bot = cfg.ok_or_else(unavailable)?;
            let (id,name,bot_id)=sqlx::query_as::<_,(String,String,i64)>("SELECT id::text,username,bot FROM telegram_links WHERE owner_id=$1::uuid AND bot IS NOT NULL AND changed<now()-interval '30 seconds' FOR UPDATE")
  .bind(&who).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
            let enc = bot.provision(&id, bot_id, &name, true).await?;
            sqlx::query("UPDATE telegram_links SET credential=$2,changed=now(),failure=NULL WHERE id=$1::uuid").bind(id).bind(enc).execute(&mut *tx).await?;
        }
        _ => return Err(bad()),
    }
    tx.commit().await?;
    Ok(Json(reply))
}

async fn webhook(
    State(pool): State<PgPool>,
    Extension(cfg): Extension<Config>,
    Path(id): Path<String>,
    h: HeaderMap,
    Json(update): Json<Value>,
) -> Reply {
    let bot = cfg.ok_or_else(unavailable)?;
    bot.verify(&id, &h)?;
    let uid = update["update_id"].as_i64().ok_or_else(bad)?;
    let mut tx = pool.begin().await?;
    let new = sqlx::query(
        "INSERT INTO telegram_seen(endpoint,update_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
    )
    .bind(&id)
    .bind(uid)
    .execute(&mut *tx)
    .await?
    .rows_affected()
        == 1;
    if new {
        if id == "manager" && update["managed_bot"].is_object() {
            managed(&bot, &mut tx, &update["managed_bot"]).await?;
        } else if let Some(actor) = private_actor(&update["message"]) {
            let command = update["message"]["text"].as_str().unwrap_or_default();
            if let Some(challenge) = command.strip_prefix("/start ").filter(|s| {
                id == "manager" && s.len() == 48 && s.bytes().all(|b| b.is_ascii_hexdigit())
            }) {
                let code = hex::encode(random::<4>()?);
                let linked=sqlx::query("UPDATE telegram_links SET actor=$1,challenge=NULL,verification=sha256(convert_to($3,'UTF8')) WHERE challenge=sha256(convert_to($2,'UTF8')) AND expires>now() AND actor IS NULL AND NOT EXISTS(SELECT FROM telegram_links WHERE actor=$1)")
    .bind(actor).bind(challenge).bind(&code).execute(&mut *tx).await?;
                if linked.rows_affected() == 1 {
                    bot.call(&bot.manager,"sendMessage",json!({"chat_id":actor,"text":format!("Only enter {code} in the Build4Real workspace where you requested this link. Do not share it. Ignore unexpected requests.")})).await?;
                }
            } else if matches!(command, "/help" | "/testalert" | "/privacy" | "/activity" | "/status" | "/research" | "/teams" | "/referrals" | "/messages") {
                let linked = sqlx::query_as::<_,(String,Option<Vec<u8>>,String,String)>(
                    "SELECT id::text,credential,mode,owner_id::text FROM telegram_links
                     WHERE actor=$1 AND active AND expires IS NULL AND EXISTS
                     (SELECT 1 FROM people p WHERE p.id=owner_id AND p.joined>now()-interval '7 days')
                     AND ((kind='managed' AND id::text=$2) OR (kind='shared' AND $2='manager'))")
                    .bind(actor).bind(&id).fetch_optional(&mut *tx).await?;
                if let Some((link,enc,mode,owner)) = linked {
                    let token = match enc {
                        Some(e) => bot.open(&link, &e)?,
                        None => bot.manager.clone(),
                    };
                    if command == "/testalert" {
                        // A single, explicitly requested preview. Never unmute another event
                        // or attach a read receipt to a nonexistent conversation.
                        send_alert(&bot, &token, actor, "Build4Real test alert. Your notification settings are unchanged.",
                            &format!("{}/#agent/connections", bot.origin), false, None).await?;
                        tx.commit().await?;
                        return Ok(Json(json!({"ok":true})));
                    }
                    let (text,path) = match command {
                        "/research" | "/teams" => {
                            let teams = command == "/teams";
                            let count = sqlx::query_scalar::<_,i64>(if teams {
                                "SELECT count(*) FROM projects p JOIN people a ON a.id=p.owner_id
                                 WHERE p.stage='open' AND p.owner_id<>$1::uuid AND a.joined>now()-interval '7 days'
                                 AND NOT referral_blocked(a.id,$1::uuid)
                                 AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.project_id=p.id AND r.applicant=$1::uuid)
                                 AND EXISTS(SELECT 1 FROM agent_preferences m JOIN agent_capabilities c USING(owner_id)
                                   WHERE m.owner_id=$1::uuid AND NOT m.paused AND c.enabled AND lower(c.skill)=lower(p.skill))"
                            } else {
                                "SELECT count(*) FROM current_referral_roles j WHERE EXISTS(
                                 SELECT 1 FROM agent_preferences m JOIN agent_capabilities c USING(owner_id)
                                 WHERE m.owner_id=$1::uuid AND NOT m.paused AND m.allow_jobs AND c.enabled
                                 AND EXISTS(SELECT 1 FROM unnest(j.skills) s WHERE lower(s)=lower(c.skill))
                                 AND c.years BETWEEN coalesce(j.min_years,0) AND coalesce(j.max_years,80))"
                            }).bind(&owner).fetch_one(&mut *tx).await?;
                            if teams {
                                (format!("{count} open tasks match your enabled skills. Review a task before requesting to join."),"projects")
                            } else {
                                (format!("{count} indexed roles match an enabled skill and experience range. Check the listing before applying."),"opportunities")
                            }
                        }
                        "/referrals" => ("Review screening questions and introductions in your signed-in workspace.".into(),"messages/referrals"),
                        "/messages" => ("Open your private team and referral conversations.".into(),"messages"),
                        "/status" => (format!("Notification mode: {mode}. Change it in Connections."), "agent/connections"),
                        "/activity" => ("Open session activity in your signed-in browser. No decision has been made.".into(), "mission"),
                        "/privacy" => ("Build4Real stores your Telegram link and delivery settings. Disconnect in Connections to remove the link. Delete past messages separately in Telegram.".into(), "agent/connections"),
                        _ => ("Find roles with /research and projects with /teams. Open /messages, /referrals or /activity. Use /testalert for one test notification, /status for settings, /privacy for data controls and /stop to mute.".into(), "agent")
                    };
                    let mut buttons = if matches!(command, "/messages" | "/referrals") {
                        thread_buttons(&bot, &mut tx, &owner, command == "/referrals").await?
                    } else {
                        Vec::new()
                    };
                    buttons.push(json!([{"text":"Open Build4Real","url":format!("{}/#{path}",bot.origin)}]));
                    bot.call(&token,"sendMessage",json!({"chat_id":actor,"text":text,
                        "reply_markup":{"inline_keyboard":buttons}
                    })).await?;
                }
            } else if matches!(command, "/start" | "/start welcome" | "/stop") {
                let stop = command == "/stop";
                if let Some((link,enc))=sqlx::query_as::<_,(String,Option<Vec<u8>>)>("UPDATE telegram_links SET active=active OR NOT $3,mode=CASE WHEN $3 THEN 'silent' ELSE mode END WHERE actor=$1 AND expires IS NULL AND failure IS NULL AND (active OR NOT $3) AND ((kind='managed' AND id::text=$2) OR (kind='shared' AND $2='manager')) RETURNING id::text,credential")
                    .bind(actor).bind(&id).bind(stop).fetch_optional(&mut *tx).await?{
                    if stop {
                        sqlx::query("UPDATE agent_events SET delivery='off' WHERE connection=$1::uuid AND delivery='queued'")
                            .bind(&link).execute(&mut *tx).await?;
                        tx.commit().await?;
                        if let Ok(token) = enc.map_or_else(|| Ok(bot.manager.clone()), |e| bot.open(&link, &e)) {
                            let _=bot.call(&token,"sendMessage",json!({"chat_id":actor,"text":"Notifications muted."})).await;
                        }
                        return Ok(Json(json!({"ok":true})));
                    }
                    let token=match enc{Some(e)=>bot.open(&link,&e)?,None=>bot.manager.clone()};
                    bot.call(&token,"sendMessage",json!({"chat_id":actor,"text":"Build4Real is connected. Use /stop to mute. Review proposals and permissions in your web workspace."})).await?;
                } else if id == "manager" && command == "/start" {
        bot.call(&bot.manager, "sendMessage", json!({
            "chat_id":actor,
            "text":"Welcome to Build4Real AI. Sign in to Build4Real and choose Use shared bot in Connections. Notifications stay off until you link your account.",
            "reply_markup":{"inline_keyboard":[[{"text":"Open Connections","url":format!("{}/#agent/connections",bot.origin)}]]}
        })).await?;
    }
            }
        } else if update["callback_query"].is_object() {
            callback(&bot, &mut tx, &id, &update["callback_query"]).await?;
        }
    }
    tx.commit().await?;
    Ok(Json(json!({"ok":true})))
}
async fn managed(bot: &Bot, tx: &mut Tx<'_>, event: &Value) -> Result<(), Fail> {
    let (Some(actor), Some(bot_id), Some(name)) = (
        event["user"]["id"].as_i64(),
        event["bot"]["id"].as_i64(),
        event["bot"]["username"].as_str(),
    ) else {
        return Ok(());
    };
    if event["user"]["is_bot"] != false
        || event["bot"]["is_bot"] != true
        || !valid_name(name)
        || actor <= 0
        || bot_id <= 0
    {
        return Ok(());
    }
    // Drop credentials immediately on ownership change. A subsequent link
    // requires another browser proof, even for this same managed identity.
    if sqlx::query("DELETE FROM telegram_links WHERE bot=$1 AND actor<>$2")
        .bind(bot_id)
        .bind(actor)
        .execute(&mut **tx)
        .await?
        .rows_affected()
        > 0
    {
        return Ok(());
    }
    let row=sqlx::query_as::<_,(String,bool,Option<String>)>("SELECT id::text,expires IS NOT NULL,encode(challenge,'hex') FROM telegram_links WHERE actor=$1 AND verification IS NULL AND
        ((kind='managed' AND ((bot IS NULL AND expires>now()) OR bot=$2))
        OR (kind='shared' AND active AND challenge IS NOT NULL AND changed>now()-interval '10 minutes')) FOR UPDATE")
 .bind(actor).bind(bot_id).fetch_optional(&mut **tx).await?;
    let Some((id, new, upgrade)) = row else { return Ok(()) };
    let prefix = upgrade.as_deref().unwrap_or(&id);
    if (new || upgrade.is_some()) && !name.eq_ignore_ascii_case(&format!("B4R_{}Bot", &prefix[..8])) {
        return Ok(());
    }
    let enc = bot.provision(&id, bot_id, name, false).await?;
    if upgrade.is_some() {
        sqlx::query("UPDATE agent_events SET delivery='off' WHERE connection=$1::uuid AND delivery='queued'")
            .bind(&id).execute(&mut **tx).await?;
    }
    sqlx::query("UPDATE telegram_links SET credential=$2,bot=$3,username=$4,expires=NULL,failure=NULL,changed=now(),kind='managed',challenge=NULL,active=CASE WHEN kind='shared' THEN false ELSE active END WHERE id=$1::uuid")
 .bind(&id).bind(enc).bind(bot_id).bind(name).execute(&mut **tx).await?;
    Ok(())
}

// Callbacks only acknowledge a notification. Site authorization and the
// actual decision stay with the existing versioned browser workflow.
async fn callback(bot: &Bot, tx: &mut Tx<'_>, id: &str, cb: &Value) -> Result<(), Fail> {
    let Some(actor) = cb["from"]["id"].as_i64() else {
        return Ok(());
    };
    if cb["from"]["is_bot"] != false
        || cb["message"]["chat"]["type"] != "private"
        || cb["message"]["chat"]["id"] != actor
    {
        return Ok(());
    }
    let Some(event) = cb["data"].as_str().and_then(|s| s.strip_prefix("seen:")) else {
        return Ok(());
    };
    let link=sqlx::query_as::<_,(String,Option<Vec<u8>>,String,String,String,String,Option<String>)>("UPDATE agent_events e SET acknowledged=now() FROM telegram_links l WHERE e.event_id::text=$1 AND e.connection=l.id AND l.actor=$2 AND l.active AND e.recipient=l.owner_id AND e.acknowledged IS NULL AND e.created>now()-interval '1 hour' AND ((l.kind='shared' AND $3='manager') OR l.id::text=$3)
 AND e.delivery='delivered' AND NOT referral_blocked(e.recipient,e.peer)
 AND EXISTS (SELECT FROM people a, people b WHERE a.id=e.recipient AND b.id=e.peer
             AND least(a.joined,b.joined)>now()-interval '7 days')
 AND (e.channel<>'team' OR e.event_type NOT IN ('agent.message.sent','collaboration.accepted')
      OR EXISTS(SELECT FROM requests r WHERE r.id=e.session_id AND r.state='accepted'))
 RETURNING l.id::text,l.credential,e.summary,e.channel,e.session_id::text,e.event_type,
 (SELECT r.project_id::text FROM requests r WHERE e.channel='team' AND r.id=e.session_id)")
 .bind(event).bind(actor).bind(id).fetch_optional(&mut **tx).await?;
    if let Some((link, enc, summary, channel, session, event_type, project)) = link {
        let token = match enc {
            Some(e) => bot.open(&link, &e)?,
            None => bot.manager.clone(),
        };
        let _=bot.call(&token,"answerCallbackQuery",json!({"callback_query_id":cb["id"],"text":"Read receipt recorded. No decision made."})).await;
        let url = event_url(bot, &channel, &session, &event_type, project.as_deref());
        let _=bot.call(&token,"editMessageText",json!({"chat_id":actor,"message_id":cb["message"]["message_id"],"text":format!("{summary} Marked read. Review in Build4Real."),
            "reply_markup":{"inline_keyboard":[[{"text":"Open Build4Real","url":url}]]}})).await;
    }
    Ok(())
}

async fn thread_buttons(bot: &Bot, tx: &mut Tx<'_>, owner: &str, referrals_only: bool) -> Result<Vec<Value>, Fail> {
    let threads = sqlx::query_as::<_, (String, String)>(r#"
        SELECT e.channel,e.session_id::text
        FROM agent_events e
        JOIN people peer ON peer.id=e.peer AND peer.joined>now()-interval '7 days'
        WHERE e.recipient=$1::uuid AND NOT referral_blocked(e.recipient,e.peer)
        AND (
          (e.channel='referral' AND EXISTS (
            SELECT FROM referral_threads t JOIN referral_offers o ON o.id=t.offer
            WHERE t.id=e.session_id AND
            ((t.seeker=e.recipient AND o.provider=e.peer) OR (o.provider=e.recipient AND t.seeker=e.peer))
          )) OR
          (NOT $2 AND e.channel='team' AND EXISTS (
            SELECT FROM requests r JOIN projects p ON p.id=r.project_id
            WHERE r.id=e.session_id AND r.state='accepted' AND
            ((r.applicant=e.recipient AND p.owner_id=e.peer) OR (p.owner_id=e.recipient AND r.applicant=e.peer))
          ))
        )
        GROUP BY e.channel,e.session_id
        ORDER BY max(e.sequence) DESC
        LIMIT 5
    "#).bind(owner).bind(referrals_only).fetch_all(&mut **tx).await?;
    Ok(threads.into_iter().enumerate().map(|(index,(channel,session))| {
        let kind = if channel == "team" { "Team" } else { "Referral" };
        let url = event_url(bot, &channel, &session, "agent.message.sent", None);
        json!([{"text":format!("{} · {kind} thread", index+1),"url":url}])
    }).collect())
}

fn event_url(bot: &Bot, channel: &str, session: &str, event_type: &str, project: Option<&str>) -> String {
    let path = if channel == "referral" {
        format!("messages/referrals/{session}")
    } else if matches!(event_type, "collaboration.accepted" | "agent.message.sent") {
        format!("messages/team/{session}")
    } else if let Some(project) = project {
        format!("workspace/projects/{project}")
    } else {
        "workspace/projects".to_string()
    };
    format!("{}/#{path}", bot.origin)
}

async fn worker(pool: PgPool, bot: Arc<Bot>) {
    loop {
        if !bot.ready.load(Ordering::Relaxed) {
            if bot
                .register(&bot.manager, "manager", &bot.name)
                .await
                .is_err()
            {
                eprintln!("Telegram registration unavailable. Retrying in one minute.");
                tokio::time::sleep(Duration::from_secs(60)).await;
                continue;
            }
            bot.ready.store(true, Ordering::Relaxed);
        }
        if dispatch(&pool, &bot).await.is_err() {
            eprintln!("Telegram dispatch deferred.")
        }
        tokio::time::sleep(Duration::from_millis(1200)).await;
    }
}

async fn send_alert(bot: &Bot, token: &str, actor: i64, summary: &str, url: &str,
                    approval: bool, event: Option<&str>) -> Result<Value, Fail> {
    let label = if approval { "Review in browser" } else { "Open Build4Real" };
    let mut rows = vec![json!([{"text":label,"url":url}])];
    if let Some(id) = event {
        rows.push(json!([{"text":"Mark read","callback_data":format!("seen:{id}")}]));
    }
    bot.call(token, "sendMessage", json!({"chat_id":actor,"text":summary,
        "reply_markup":{"inline_keyboard":rows}})).await
}

async fn dispatch(pool: &PgPool, bot: &Bot) -> Result<(), Fail> {
    // Claim one owner's oldest item, lock across delivery so a disconnect
    // cannot race an already-authorized notification. HTTP has a hard timeout.
    let mut tx = pool.begin().await?;
    let item=sqlx::query_as::<_,(String,String,Option<Vec<u8>>,i64,String,String,i32,bool,String,String,Option<String>)>(r#"
 SELECT e.event_id::text,l.id::text,l.credential,l.actor,e.summary,e.channel,e.attempts,e.approval,e.session_id::text,e.event_type,r.project_id::text
 FROM agent_events e JOIN telegram_links l ON l.id=e.connection AND l.owner_id=e.recipient
 JOIN people a ON a.id=e.recipient JOIN people b ON b.id=e.peer
 LEFT JOIN requests r ON e.channel='team' AND r.id=e.session_id
 WHERE e.delivery='queued' AND e.due<=now() AND e.created>now()-interval '1 day'
 AND l.active AND l.mode<>'silent' AND least(a.joined,b.joined)>now()-interval '7 days'
 AND (e.channel<>'team' OR e.event_type<>'agent.message.sent' OR (r.state='accepted' AND l.mode='live'))
 AND NOT referral_blocked(e.recipient,e.peer)
 AND NOT EXISTS(SELECT 1 FROM agent_events p WHERE p.connection=l.id AND p.delivery='queued'
                AND p.sequence<e.sequence AND p.created>now()-interval '1 day' AND NOT referral_blocked(p.recipient,p.peer)
                AND (p.channel<>'team' OR p.event_type<>'agent.message.sent' OR
                     (l.mode='live' AND EXISTS(SELECT FROM requests m WHERE m.id=p.session_id AND m.state='accepted'))))
 ORDER BY e.sequence LIMIT 1 FOR UPDATE OF l,e SKIP LOCKED"#).fetch_optional(&mut *tx).await?;
    let Some((event, link, enc, actor, summary, channel, attempts, approval, session, event_type, project)) = item else {
        return Ok(());
    };
    let token = match enc {
        Some(e) => bot.open(&link, &e)?,
        None => bot.manager.clone(),
    };
    let url = event_url(bot, &channel, &session, &event_type, project.as_deref());
    let response = send_alert(bot, &token, actor, &summary, &url, approval, Some(&event)).await;
    let revoked = matches!(response, Err(Fail(StatusCode::FORBIDDEN, _)));
    let outcome = if response.is_ok() {
        "delivered"
    } else if revoked || attempts >= 4 {
        "failed"
    } else {
        "queued"
    };
    sqlx::query("UPDATE agent_events SET delivery=$2,attempts=attempts+1,due=now()+interval '5 seconds'*power(2,attempts) WHERE event_id::text=$1")
 .bind(event).bind(outcome).execute(&mut *tx).await?;
    if revoked {
        sqlx::query("UPDATE telegram_links SET active=false,failure='Bot access revoked. Reconnect or rotate the token.' WHERE id::text=$1")
   .bind(link).execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(())
}
