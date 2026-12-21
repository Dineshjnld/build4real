#![forbid(unsafe_code)]
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{Html, IntoResponse},
    routing::{get, post},
    Json, Router,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
const PARTNER: &str = "http://127.0.0.1:8747";
const HOME: &str = "http://127.0.0.1:8746";
type Board = Arc<Mutex<Vec<Task>>>;
#[derive(Clone, Serialize)]
struct Task {
    id: u32,
    title: &'static str,
    skill: &'static str,
    minutes: u16,
    reviewer: &'static str,
    brief: &'static str,
    done: &'static str,
    open: bool,
    revision: u64,
}
fn seed() -> Vec<Task> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as u64;
    vec![
        Task {
            id: 101,
            title: "Flag missing rainfall readings",
            skill: "Python",
            minutes: 45,
            reviewer: "Jo",
            brief: "Keep missing rainfall values distinct from days with zero rain.",
            done: "A blank reading raises a warning. A zero stays valid.",
            open: true,
            revision: stamp,
        },
        Task {
            id: 102,
            title: "Validate station coordinates",
            skill: "Rust",
            minutes: 60,
            reviewer: "Lina",
            brief: "Check latitude and longitude before importing a station.",
            done: "Accept boundary values and reject out-of-range coordinates in tests.",
            open: true,
            revision: stamp,
        },
    ]
}
async fn tasks(State(board): State<Board>) -> Json<Vec<Task>> {
    Json(board.lock().unwrap().clone())
}
async fn change(
    State(board): State<Board>,
    Path((id, revision)): Path<(u32, u64)>,
    headers: HeaderMap,
) -> StatusCode {
    if headers.get("origin").and_then(|v| v.to_str().ok()) != Some(PARTNER)
        || headers.get("host").and_then(|v| v.to_str().ok()) != Some("127.0.0.1:8747")
    {
        return StatusCode::FORBIDDEN;
    }
    let mut rows = board.lock().unwrap();
    let Some(task) = rows.iter_mut().find(|x| x.id == id) else {
        return StatusCode::NOT_FOUND;
    };
    if task.revision != revision {
        return StatusCode::CONFLICT;
    }
    task.open = !task.open;
    task.revision += 1;
    StatusCode::NO_CONTENT
}
async fn manifest() -> Json<Value> {
    Json(
        json!({"brand":"Field Station","networks":[{"name":"field_station","front_man":"steward","hocon":"./field_station.network.json","description":"Read the public weather station task snapshot."}],"allowed_peers":[],"peer_policy":{"mode":"closed","deny_origins":[]},"llm_router":{"base_url":"https://api.otari.ai/api/v1","mock":false}}),
    )
}
async fn network(State(board): State<Board>) -> Json<Value> {
    let rows = board.lock().unwrap();
    let open:Vec<_>=rows.iter().filter(|t|t.open).map(|t|json!({"id":t.id,"title":t.title,"skill":t.skill,"minutes":t.minutes,"revision":t.revision})).collect();
    Json(
        json!({"metadata":{"description":"Fictional public weather station work"},"max_steps":3,"tools":[{"name":"steward","function":{"description":"Return a snapshot of the fictional public Field Station tasks."},"instructions":format!("Report only this sample snapshot. It may expire. Recheck before saving. No applications. Open tasks: {}",json!(open)),"tools":[]}]}),
    )
}
#[tokio::main]
async fn main() -> std::io::Result<()> {
    let app = Router::new()
        .route("/", get(|| async { Html(include_str!("station.html")) }))
        .route("/tasks", get(tasks))
        .route(
            "/links.json",
            get(|| async { Json(json!({"version":1,"networks":{"field_station":{}}})) }),
        )
        .route("/agent-manifest.json", get(manifest))
        .route("/field_station.network.json", get(network))
        .route("/demo/{id}/{revision}", post(change))
        .with_state(Arc::new(Mutex::new(seed())))
        .layer(axum::middleware::map_response(
            |r: axum::response::Response| async move {
                (
                    [
                        ("cache-control", "no-store"),
                        ("access-control-allow-origin", HOME),
                        ("x-content-type-options", "nosniff"),
                        ("x-frame-options", "DENY"),
                        ("referrer-policy", "no-referrer"),
                    ],
                    r,
                )
                    .into_response()
            },
        ));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8747").await?;
    println!("Field Station demo at {PARTNER}");
    axum::serve(listener, app).await
}
