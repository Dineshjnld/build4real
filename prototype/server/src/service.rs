use axum::{
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde_json::{json, Value};
use sqlx::{postgres::PgPoolOptions, PgPool};
use tower_http::services::{ServeDir, ServeFile};
mod ai;
mod api;
mod screening;
mod skills;
mod scouts;
mod safety;
mod activity;
mod meeting;
mod auth;
mod studio;
mod telegram;
#[derive(Debug)]
struct Fail(StatusCode, &'static str);
impl IntoResponse for Fail {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"error":self.1}))).into_response()
    }
}
fn bad() -> Fail {
    Fail(
        StatusCode::BAD_REQUEST,
        "Check the required fields and try again.",
    )
}
fn conflict() -> Fail {
    Fail(
        StatusCode::CONFLICT,
        "Not available. Refresh to see the latest state.",
    )
}
impl From<sqlx::Error> for Fail {
    fn from(e: sqlx::Error) -> Self {
        let code = e.as_database_error().and_then(|db| db.code())
            .filter(|code| code.len() == 5 && code.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit()));
        eprintln!("Database request failed ({})", code.as_deref().unwrap_or("unavailable"));
        Fail(StatusCode::SERVICE_UNAVAILABLE, "Workspace unavailable.")
    }
}
fn hosted() -> bool { std::env::var("B4R_RENDER").as_deref()==Ok("1") }
fn public_host() -> String {
    std::env::var("RENDER_EXTERNAL_HOSTNAME").unwrap_or_default()
}
fn origin() -> String {
    if hosted() && public_host()=="build4real-app.onrender.com" {
        return "https://build4real-seven.vercel.app".to_owned();
    }
    if hosted() { return format!("https://{}",public_host()); }
    format!("http://127.0.0.1:{}", port())
}
fn port() -> u16 {
    std::env::var(if hosted() {"PORT"} else {"B4R_PORT"})
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(8746)
}
fn guard(h: &HeaderMap) -> Result<(), Fail> {
    let Some(req_origin) = h.get("origin").and_then(|x| x.to_str().ok()) else {
        return Err(Fail(StatusCode::FORBIDDEN, "Origin denied."));
    };
    let primary = origin();
    let allowed = req_origin == primary
        || (hosted()
            && !public_host().is_empty()
            && req_origin == format!("https://{}", public_host()));
    if !allowed {
        return Err(Fail(StatusCode::FORBIDDEN, "Origin denied."));
    }
    Ok(())
}
async fn ready(State(pool): State<PgPool>) -> StatusCode {
    let probe = sqlx::query_scalar::<_, bool>(
        "SELECT current_user='b4r_app' AND has_table_privilege('account_sessions','SELECT') AND has_table_privilege('auth_flows','INSERT')"
    ).fetch_one(&pool);
    match tokio::time::timeout(std::time::Duration::from_secs(2), probe).await {
        Ok(Ok(true)) => StatusCode::OK,
        _ => StatusCode::SERVICE_UNAVAILABLE,
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    if hosted() {
        let host=public_host();
        let suffix=if std::env::var_os("K_SERVICE").is_some(){".run.app"}else{".onrender.com"};
        let label=if std::env::var("B4R_SELF_HOST").as_deref()==Ok(host.as_str()) && host.contains('.') {
            host.as_str()
        } else { host.strip_suffix(suffix).unwrap_or("") };
        if label.is_empty() || !label.split('.').all(|part| !part.is_empty() && part.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c==b'-')) {
            return Err("Missing or invalid service hostname".into());
        }
    }
    let pool = PgPoolOptions::new()
        .max_connections(12)
        .connect(&std::env::var("B4R_DB")?)
        .await?;
    let restricted = sqlx::query_scalar::<_, bool>(r#"
        SELECT current_user='b4r_app'
          AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)
          AND NOT has_schema_privilege('public','CREATE')
          AND NOT EXISTS (
            SELECT 1 FROM (VALUES ('startups'),('opportunities')) AS t(name)
            WHERE has_column_privilege(name,'state','UPDATE,INSERT')
               OR has_column_privilege(name,'reviewed','UPDATE,INSERT')
          )
          AND NOT pg_has_role(current_user,'b4r_review','MEMBER')
          AND NOT pg_has_role(current_user,'b4r_feed','MEMBER')
          AND NOT has_table_privilege('referral_catalog','INSERT,UPDATE,DELETE')
          AND has_table_privilege('auth_flows','SELECT')
          AND has_table_privilege('auth_flows','INSERT')
          AND has_table_privilege('auth_flows','DELETE')
          AND NOT has_table_privilege('auth_flows','UPDATE')
          AND NOT has_table_privilege('auth_flows','TRUNCATE')
          AND has_table_privilege('github_preview_attempts','SELECT')
          AND has_column_privilege('github_preview_attempts','owner_id','INSERT')
          AND has_table_privilege('github_preview_attempts','DELETE')
          AND NOT has_table_privilege('github_preview_attempts','UPDATE')
          AND NOT has_table_privilege('github_preview_attempts','TRUNCATE')
          AND has_table_privilege('auth_start_attempts','SELECT')
          AND has_table_privilege('auth_start_attempts','INSERT')
          AND has_table_privilege('auth_start_attempts','DELETE')
          AND NOT has_table_privilege('auth_start_attempts','UPDATE')
          AND NOT has_table_privilege('auth_start_attempts','TRUNCATE')
          AND NOT has_column_privilege('referral_reports','state','UPDATE,INSERT')
          AND NOT has_column_privilege('people','referral_hold','UPDATE,INSERT')
        FROM pg_roles WHERE rolname=current_user
    "#).fetch_one(&pool).await?;
    if !restricted {
        return Err("Workspace requires the restricted application database role.".into());
    }
    let activity = activity::listen(&pool).await?;
    let authenticator = auth::setup()?;
    tokio::spawn(scouts::worker(pool.clone()));
    let cleanup = pool.clone();
    tokio::spawn(async move {
        loop {
            if sqlx::raw_sql("DELETE FROM telegram_seen WHERE received<now()-interval '24 hours';
                DELETE FROM telegram_links WHERE expires<=now();
                UPDATE agent_events SET delivery='failed' WHERE delivery='queued' AND created<=now()-interval '1 day';
                DELETE FROM agent_events WHERE created<=now()-interval '7 days';").execute(&cleanup).await.is_err(){
                eprintln!("Relay cleanup deferred.");
            }
            if sqlx::query("DELETE FROM account_sessions WHERE expires<=now()").execute(&cleanup).await.is_err(){
                eprintln!("Session cleanup deferred.");
            }
            if sqlx::query("DELETE FROM auth_flows WHERE expires<=now()").execute(&cleanup).await.is_err(){
                eprintln!("Passkey flow cleanup deferred.");
            }
            let delay = match sqlx::query_scalar::<_,i64>("SELECT expire_demo_batch()")
                .fetch_one(&cleanup).await {
                Ok(100) => 1,
                Ok(_) => 60,
                Err(_) => {
                    eprintln!("Demo cleanup failed. Retrying in one minute.");
                    60
                }
            };
            tokio::time::sleep(std::time::Duration::from_secs(delay)).await;
        }
    });
    let mut app=Router::new()
 .merge(telegram::routes(pool.clone()))
 .route("/healthz",get(||async{"ok"}))
 .route("/readyz",get(ready))
 .route("/api/studio",get(studio::read).post(studio::save))
 .route("/api/meeting",post(meeting::exchange))
 .route("/api/workspace",get(api::board).post(api::action))
 .route("/api/auth/status",get(auth::status))
 .route("/api/auth/begin",post(auth::begin))
 .route("/api/auth/finish",post(auth::finish))
 .route("/api/auth/manage",post(auth::manage))
 .route_service("/passkey",ServeFile::new("passkey.html"))
 .route_service("/passkey.js",ServeFile::new("passkey.js"))
 .route_service("/passkey.css",ServeFile::new("passkey.css"))
 .route("/api/referrals/evidence",get(screening::evidence))
 .route("/api/skills/{record}",get(skills::details))
 .route("/api/skills/repository",post(skills::repository))
 .route("/api/referrals/city",get(screening::city))
 .route("/api/referrals/catalog",get(screening::catalog))
 .route("/api/referrals",get(activity::snapshot))
 .route("/api/referrals/stream",get(activity::stream).layer(axum::Extension(activity)))
 .route("/api/openings",get(api::openings))
 .route("/api/startups",get(api::directory))
 .route("/api/opportunities",get(api::opportunities))
 .route("/api/model",get(||async{Json(json!({"ready":ai::key().is_some()}))}))
 .route("/api/ai/chat/completions",post(ai::chat))
 .route("/agent-manifest.json",get(||async{
 let mut m:Value=serde_json::from_str(include_str!("../../agent-manifest.json")).unwrap();
 if hosted(){
     if let Some(peers)=m.get_mut("allowed_peers").and_then(Value::as_array_mut){
         peers.retain(|p|p.as_str().is_some_and(|s|s.starts_with("https://")));
     }
     return Json(m);
 }
 m["llm_router"]=json!({"base_url":format!("{}/api/ai",origin()),"publisher_funded":true,"mock":false});
 Json(m)
 }))
 .route("/build4real.network.json",get(||async{
 let mut m:Value=serde_json::from_str(include_str!("../../build4real.network.json")).unwrap();
 if hosted(){return Json(m);}
 m["llm_config"]["model_name"]=json!("gpt-4.1-mini");Json(m)
 }))
 .route_service("/",ServeFile::new("index.html"))
 .nest_service("/assets",ServeDir::new("assets"))
 .route_service("/bridge/action-bridge.html",ServeFile::new("bridge/action-bridge.html"))
 .route_service("/bridge/agent-manifest.json",ServeFile::new("bridge/agent-manifest.json"))
 .route_service("/bridge/bridge-actions.js",ServeFile::new("bridge/bridge-actions.js"))
 .route_service("/llms.txt",ServeFile::new("llms.txt"))
 .route_service("/.well-known/nsdeploy.json",ServeFile::new(".well-known/nsdeploy.json"))
 .route_service("/.well-known/nsdeploy-agent.json",ServeFile::new(".well-known/nsdeploy-agent.json"))
 .route_service("/.well-known/agent-card.json",ServeFile::new(".well-known/agent-card.json"))
 .route_service("/.well-known/agent.json",ServeFile::new(".well-known/agent.json"))
 .route_service("/.well-known/ai-catalog.json",ServeFile::new(".well-known/ai-catalog.json"))
 .route_service("/.well-known/mcp/server-card.json",ServeFile::new(".well-known/mcp/server-card.json"))
 .route_service("/agent-mcp.json",ServeFile::new("agent-mcp.json"))
 .nest_service("/runtime",ServeDir::new("runtime"));
    for f in [
        "index.html",
        "links.json",
        "app.js",
        "board.js",
        "fit.js",
        "fit.wasm",
        "site-actions.js",
        "station.js",
        "style.css",
        "workspace.js",
        "atlas.js",
        "workspace.css",
        "COGNIZANT-LICENSE.txt",
    ] {
        app = app.route_service(&format!("/{f}"), ServeFile::new(f));
    }
    let app = app
        .layer(axum::Extension(authenticator))
        .layer(DefaultBodyLimit::max(49152))
        .layer(axum::middleware::from_fn(
            |req: axum::extract::Request, next: axum::middleware::Next| async move {
                let ceremony=matches!(req.uri().path(),"/passkey"|"/passkey.js"|"/passkey.css");
                let host=if ceremony{"localhost"}else{"127.0.0.1"};
                let expected=if hosted(){public_host()}else{format!("{host}:{}",port())};
                if !(hosted() && req.uri().path()=="/healthz") && req.headers().get("host").and_then(|h| h.to_str().ok())
                    != Some(expected.as_str())
                {
                    return StatusCode::FORBIDDEN.into_response();
                }
                let bridge = req.uri().path() == "/bridge/action-bridge.html";
                let public = matches!(
                    req.uri().path(),
                    "/links.json" | "/agent-manifest.json" | "/build4real.network.json"
                    | "/agent-mcp.json" | "/bridge/agent-manifest.json" | "/bridge/bridge-actions.js"
                    | "/llms.txt" | "/.well-known/nsdeploy.json" | "/.well-known/nsdeploy-agent.json"
                    | "/.well-known/agent-card.json" | "/.well-known/agent.json"
                    | "/.well-known/ai-catalog.json" | "/.well-known/mcp/server-card.json"
                );
                let mut r = next.run(req).await;
                let h = r.headers_mut();
                if hosted() {
                    let cookies:Vec<_>=h.get_all("set-cookie").iter().filter_map(|v|v.to_str().ok()).map(|v|format!("{v}; Secure")).collect();
                    h.remove("set-cookie");
                    for cookie in cookies { h.append("set-cookie",cookie.parse().unwrap()); }
                    h.insert("strict-transport-security","max-age=31536000".parse().unwrap());
                    h.insert("content-security-policy","default-src 'self'; base-uri 'none'; object-src 'none'; frame-src 'self' https://deadline-desk-agent.pages.dev; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self' data:; worker-src 'self' blob:; media-src 'self' blob:; connect-src 'self' https://huggingface.co https://us.aws.cdn.hf.co https://tiles.openfreemap.org https://deadline-desk-agent.pages.dev https://api.otari.ai https://eu.api.otari.ai https://otari.ai https://openrouter.ai https://api.openai.com https://generativelanguage.googleapis.com https://api.groq.com https://api.anthropic.com blob: data:".parse().unwrap());
                }
                if bridge {
                    h.insert("content-security-policy","default-src 'none'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'".parse().unwrap());
                }
                if ceremony {
                    h.insert("content-security-policy","default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'".parse().unwrap());
                }
                if public {
                    h.insert("access-control-allow-origin", "*".parse().unwrap());
                }
                for (k, v) in [
                    ("x-frame-options", "DENY"),
                    ("referrer-policy", "no-referrer"),
                    ("x-content-type-options", "nosniff"),
                    ("cache-control", "no-store"),
                    (
                        "permissions-policy",
                        "geolocation=(), camera=(), microphone=()",
                    ),
                ] {
                    if bridge && k == "x-frame-options" { continue; }
                    h.insert(k, v.parse().unwrap());
                }
                r
            },
        ))
        .with_state(pool);
    let socket = tokio::net::TcpListener::bind((if hosted() {"0.0.0.0"}else{"127.0.0.1"}, port())).await?;
    println!("Build4Real at {}", origin());
    axum::serve(socket, app).await?;
    Ok(())
}
