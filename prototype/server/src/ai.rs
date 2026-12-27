use super::*;
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};
static QUOTA: Mutex<Vec<Instant>> = Mutex::new(vec![]);
static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);
pub fn key() -> Option<String> {
    if hosted(){return None;}
    let path = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)?
        .join("Build4Real/openai.env");
    let s = std::fs::read_to_string(path).ok()?;
    let k = s
        .trim_start_matches('\u{feff}')
        .lines()
        .find_map(|l| l.trim().strip_prefix("OPENAI_API_KEY="))?
        .trim();
    (k.starts_with("sk-") && k.len() > 20 && k.len() < 512 && !k.contains(char::is_whitespace))
        .then(|| k.to_owned())
}
pub async fn chat(headers: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fail> {
    guard(&headers)?;
    if headers.contains_key("authorization") {
        return Err(bad());
    }
    let messages = v
        .get("messages")
        .and_then(Value::as_array)
        .filter(|m| !m.is_empty() && m.len() <= 24)
        .ok_or_else(bad)?;
    let mut payload = json!({"model":"gpt-4.1-mini","stream":true,"stream_options":{"include_usage":true},"messages":messages,"max_completion_tokens":500,"store":false});
    if let Some(tools) = v.get("tools") {
        if !tools.as_array().is_some_and(|a| {
            a.len() <= 12
                && a.iter().all(|t| {
                    matches!(
                        t["function"]["name"].as_str(),
                        Some(
                            "matcher"
                                | "directory_scout"
                                | "referral_guide"
                                | "project_lead"
                                | "website_read_open_tasks"
                                | "website_read_directory"
                                | "website_read_referral_example"
                                | "website_read_project_brief"
                                | "website_confirm_sample_commitment"
                                | "hackathon_board"
                                | "render_cruse"
                        )
                    )
                })
        }) {
            return Err(bad());
        }
        payload["tools"] = tools.clone();
    }
    let secret = key().ok_or(Fail(
        StatusCode::SERVICE_UNAVAILABLE,
        "Local OpenAI key is missing.",
    ))?;
    let limit = || {
        Fail(
            StatusCode::TOO_MANY_REQUESTS,
            "Local inference limit reached. Try later.",
        )
    };
    let permit = SLOTS.try_acquire().map_err(|_| limit())?;
    {
        let mut q = QUOTA.lock().map_err(|_| limit())?;
        q.retain(|i| i.elapsed() < Duration::from_secs(3600));
        if q.len() >= 24
            || q.iter()
                .filter(|i| i.elapsed() < Duration::from_secs(60))
                .count()
                >= 8
        {
            return Err(limit());
        }
        q.push(Instant::now());
    }
    let err = || {
        Fail(
            StatusCode::BAD_GATEWAY,
            "OpenAI request unavailable. Check account access, quota or model settings.",
        )
    };
    let r = reqwest::Client::builder()
        .timeout(Duration::from_secs(40))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| err())?
        .post("https://api.openai.com/v1/chat/completions")
        .bearer_auth(secret)
        .json(&payload)
        .send()
        .await
        .map_err(|_| err())?;
    if !r.status().is_success() {
        return Err(err());
    }
    // Poll upstream only when the browser can consume another chunk. Keeping
    // the permit with the response enforces the limit until EOF or disconnect.
    let chunks = futures_util::stream::try_unfold(
        (r, permit),
        |(mut response, permit)| async move {
            response
                .chunk()
                .await
                .map(|chunk| chunk.map(|bytes| (bytes, (response, permit))))
        },
    );
    Ok((
        [
            ("content-type", "text/event-stream"),
            ("cache-control", "no-store, no-transform"),
        ],
        axum::body::Body::from_stream(chunks),
    )
        .into_response())
}
