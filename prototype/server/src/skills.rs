use super::*;
use axum::extract::{Path, Query};
use serde::Deserialize;
use std::time::Duration;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
enum Change {
    AddSkillNote {
        revision: String,
        confirm: bool,
        record: String,
        id: String,
        topic: String,
        body: String,
    },
    SaveSkill {
        revision: String,
        confirm: bool,
        record: Option<String>,
        skill: String,
        years: i32,
        project: String,
        source: String,
        repository: Option<String>,
        testing: Option<String>,
        debugging: Option<String>,
        ownership: Option<String>,
    },
    ToggleSkill {
        revision: String,
        confirm: bool,
        record: String,
        enabled: bool,
    },
    DeleteSkill {
        revision: String,
        confirm: bool,
        record: String,
    },
}
fn plain(raw: &str, limit: usize) -> Result<&str, Fail> {
    let value = raw.trim();
    if value.is_empty() || value.chars().count() > limit || value.chars().any(char::is_control) {
        return Err(bad());
    }
    Ok(value)
}
// Accept one explicit public repository reference only. No arbitrary URLs,
// encoded path segments, query strings, tokens, branches, clones or redirects.
fn repo_name(value: &str) -> Result<String, Fail> {
    let raw = value
        .trim()
        .strip_prefix("https://github.com/")
        .unwrap_or(value.trim());
    let raw = raw.strip_suffix('/').unwrap_or(raw);
    let (owner, name) = raw.split_once('/').ok_or_else(bad)?;
    if owner.is_empty()
        || owner.len() > 39
        || owner.starts_with('-')
        || owner.ends_with('-')
        || !owner
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        || name.is_empty()
        || name.len() > 100
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
        || matches!(name, "." | "..")
        || name.ends_with(".git")
    {
        return Err(bad());
    }
    Ok(raw.to_owned())
}

// Accept one explicit public GitHub pull request reference:
// https://github.com/{owner}/{repo}/pull/{number} or {owner}/{repo}/pull/{number}.
fn pr_ref(value: &str) -> Option<(String, u64)> {
    let raw = value
        .trim()
        .strip_prefix("https://github.com/")
        .unwrap_or(value.trim());
    let raw = raw.strip_suffix('/').unwrap_or(raw);
    let mut parts = raw.split('/');
    let owner = parts.next()?;
    let name = parts.next()?;
    let kind = parts.next()?;
    let num_str = parts.next()?;
    if parts.next().is_some() || kind != "pull" {
        return None;
    }
    if num_str.is_empty() || num_str.len() > 12 || !num_str.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let number = num_str.parse::<u64>().ok().filter(|n| *n > 0)?;
    let repo = repo_name(&format!("{owner}/{name}")).ok()?;
    Some((repo, number))
}

fn repo_or_pr_ref(value: &str) -> Result<String, Fail> {
    if let Some((repo, number)) = pr_ref(value) {
        let formatted = format!("{repo}/pull/{number}");
        if formatted.len() <= 140 {
            return Ok(formatted);
        }
        return Err(bad());
    }
    repo_name(value)
}

pub(super) async fn change(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    who: &str,
    v: &Value,
) -> Result<String, Fail> {
    let change: Change = serde_json::from_value(v.clone()).map_err(|_| bad())?;
    let (revision, true) = (match &change {
        Change::AddSkillNote {revision,confirm,..} | Change::SaveSkill {
            revision, confirm, ..
        }
        | Change::ToggleSkill {
            revision, confirm, ..
        }
        | Change::DeleteSkill {
            revision, confirm, ..
        } => (revision, *confirm),
    }) else {
        return Err(bad());
    };
    // The owner lock is held by referral_action. Concurrent previews must
    // fail closed if any skill or permission has changed since review.
    let fresh = sqlx::query_scalar::<_, String>(
        "UPDATE agent_preferences SET revision=gen_random_uuid()
        WHERE owner_id=$1::uuid AND revision::text=$2 RETURNING revision::text",
    )
    .bind(who)
    .bind(revision)
    .fetch_optional(&mut **tx)
    .await?
    .ok_or_else(conflict)?;
    match change{
        Change::AddSkillNote{record,id,topic,body,..}=>{
            if !matches!(topic.as_str(),"testing"|"debugging"|"ownership"){return Err(bad())}
            // Fill one absent key without replacing the skill version or
            // changing any answers previously approved for another topic.
            let saved=sqlx::query_scalar::<_,bool>("SELECT append_screening_note($1::uuid,$2,$3,$4,$5)")
                .bind(who).bind(record).bind(id).bind(topic).bind(plain(&body,400)?)
                .fetch_one(&mut **tx).await?;
            if !saved{return Err(conflict())}
            return Ok(fresh)
        }
        Change::ToggleSkill{record,enabled,..}=>{
            if sqlx::query("UPDATE skill_projects SET enabled=$3 WHERE owner_id=$1::uuid AND id::text=$2 AND enabled<>$3")
                .bind(who).bind(record).bind(enabled).execute(&mut **tx).await?.rows_affected()!=1{return Err(conflict())}
        }
        Change::DeleteSkill{record,..}=>{
            if sqlx::query("DELETE FROM skill_projects WHERE owner_id=$1::uuid AND id::text=$2")
                .bind(who).bind(record).execute(&mut **tx).await?.rows_affected()!=1{return Err(conflict())}
        }
        Change::SaveSkill{record,skill,years,project,source,repository,testing,debugging,ownership,..}=>{
            let skill=plain(&skill,60)?;
            let project=plain(&project,500)?;
            let repo=match (source.as_str(),repository.as_deref()){
                ("project"|"resume",None|Some(""))=>None,
                ("github",Some(value))=>Some(repo_or_pr_ref(value)?),
                _=>return Err(bad())
            };
            if !(0..=80).contains(&years){return Err(bad())}
            let mut evidence=json!({});
            for (topic,note) in [("testing",testing),("debugging",debugging),("ownership",ownership)]{
                if let Some(s)=note.filter(|s|!s.trim().is_empty()){evidence[topic]=json!(plain(&s,400)?)}
            }
            let enabled=if let Some(id)=record{
                // Versions cannot change skill or silently unpause a disabled skill.
                sqlx::query_scalar::<_,bool>("DELETE FROM skill_projects WHERE owner_id=$1::uuid AND id::text=$2 AND skill=$3 RETURNING enabled")
                  .bind(who).bind(id).bind(skill).fetch_optional(&mut **tx).await?.ok_or_else(conflict)?
            }else{
                let roles:Value=serde_json::from_str(include_str!("../../assets/roles.json")).map_err(|_|bad())?;
                let known=roles.as_array().is_some_and(|a|a.iter().any(|r|r["skills"].as_array().is_some_and(|a|a.iter().any(|s|s==skill))));
                if !known && !sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM current_referral_roles WHERE $1=ANY(skills))")
                  .bind(skill).fetch_one(&mut **tx).await?{return Err(bad())}
                true
            };
            let result=sqlx::query("INSERT INTO skill_projects(owner_id,skill,years,project,source,repository,evidence,enabled)
                SELECT owner_id,$2,$3,$4,$5,$6,$7,$8 FROM agent_preferences WHERE owner_id=$1::uuid
                AND lower(skill)<>lower($2) AND NOT EXISTS(SELECT 1 FROM skill_projects WHERE owner_id=$1::uuid AND lower(skill)=lower($2))
                AND (SELECT count(*) FROM skill_projects WHERE owner_id=$1::uuid)<8")
                .bind(who).bind(skill).bind(years).bind(project).bind(source).bind(repo).bind(evidence).bind(enabled)
                .execute(&mut **tx).await?;
            if result.rows_affected()!=1{return Err(conflict())}
        }
    }
    // Re-evaluate only opted-in schedules, keeping history and read receipts.
    sqlx::query("UPDATE scout_schedules SET next_at=now() WHERE owner_id=$1::uuid AND NOT paused")
        .bind(who)
        .execute(&mut **tx)
        .await?;
    Ok(fresh)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Purpose {
    purpose: String,
}

pub(super) async fn details(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Path(record): Path<String>,
    Query(q): Query<Purpose>,
) -> Result<Json<Value>, Fail> {
    let edit = match q.purpose.as_str() {
        "edit" => true,
        "preview" => false,
        _ => return Err(bad()),
    };
    let who = api::identity(&pool, &h).await?;
    let value=sqlx::query_scalar::<_,Value>("SELECT jsonb_build_object('revision',m.revision,'project',s.project)
        || CASE WHEN $3 THEN jsonb_build_object('repository',s.repository,'notes',s.evidence) ELSE '{}'::jsonb END
        FROM agent_preferences m JOIN skill_projects s USING(owner_id) JOIN people p ON p.id=m.owner_id
        WHERE m.owner_id=nullif($1,'')::uuid AND s.id::text=$2 AND p.notice='demo-v2' AND p.joined>now()-interval '7 days'
        AND ($3 OR (s.enabled AND NOT m.paused AND m.allow_referrals AND NOT p.referral_hold))")
        .bind(who).bind(record).bind(edit).fetch_optional(&pool).await?.ok_or_else(conflict)?;
    Ok(Json(value))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Lookup {
    repository: String,
    confirm: bool,
    revision: String,
}

// The locked database transaction makes both quotas shared across replicas.
// Reservations are recorded before an outbound request, including failures.
async fn reserve(pool: &PgPool, who: &str) -> Result<(), Fail> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(hashtext('build4real:github-preview-capacity'))")
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM github_preview_attempts WHERE created<=now()-interval '1 hour'")
        .execute(&mut *tx)
        .await?;
    let reserved = sqlx::query_scalar::<_, bool>(
        "INSERT INTO github_preview_attempts(owner_id)
         SELECT $1::uuid
         WHERE (SELECT count(*) FROM github_preview_attempts WHERE created>now()-interval '1 hour')<45
           AND (SELECT count(*) FROM github_preview_attempts
                WHERE owner_id=$1::uuid AND created>now()-interval '1 hour')<10
         RETURNING true",
    )
    .bind(who)
    .fetch_optional(&mut *tx)
    .await?
    .is_some();
    if !reserved {
        return Err(Fail(
            StatusCode::TOO_MANY_REQUESTS,
            "Repository preview limit reached. Try again later.",
        ));
    }
    tx.commit().await?;
    Ok(())
}
fn unavailable() -> Fail {
    Fail(
        StatusCode::BAD_GATEWAY,
        "Could not check that public repository. Check the name or use a project note.",
    )
}
async fn check_pull_request(
    client: &reqwest::Client,
    repo: &str,
    number: u64,
) -> Result<Value, Fail> {
    let mut response = client
        .get(format!("https://api.github.com/repos/{repo}/pulls/{number}"))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| unavailable())?;
    if response.status() != StatusCode::OK {
        return Err(unavailable());
    }
    let mut bytes = vec![];
    while let Some(part) = response.chunk().await.map_err(|_| unavailable())? {
        if bytes.len() + part.len() > 262144 {
            return Err(unavailable());
        }
        bytes.extend_from_slice(&part);
    }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| unavailable())?;
    summarize_pr(repo, number, &data)
}

fn summarize_pr(repo: &str, number: u64, data: &Value) -> Result<Value, Fail> {
    let base_repo = &data["base"]["repo"];
    if base_repo["private"] != false
        || !base_repo["full_name"]
            .as_str()
            .is_some_and(|n| n.eq_ignore_ascii_case(repo))
        || data["merged"] != true
    {
        return Err(unavailable());
    }
    let author = data["user"]["login"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 60)
        .ok_or_else(unavailable)?;
    let commit_sha = data["merge_commit_sha"]
        .as_str()
        .or_else(|| data["head"]["sha"].as_str())
        .filter(|s| s.len() >= 7 && s.len() <= 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or_else(unavailable)?;
    let changed_files = data["changed_files"].as_u64().unwrap_or(0);
    let language = base_repo["language"].as_str().filter(|s| s.len() <= 60);
    Ok(json!({
        "repository": base_repo["full_name"],
        "pull_request": number,
        "merged": true,
        "author": author,
        "commit_sha": commit_sha,
        "changed_files": changed_files,
        "language": language,
        "archived": base_repo["archived"] == true,
        "fork": base_repo["fork"] == true
    }))
}

pub(super) async fn repository(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Json(v): Json<Lookup>,
) -> Result<Json<Value>, Fail> {
    guard(&h)?;
    if !v.confirm {
        return Err(bad());
    }
    let pr = pr_ref(&v.repository);
    let repo = match &pr {
        Some((r, _)) => r.clone(),
        None => repo_name(&v.repository)?,
    };
    let who = api::identity(&pool, &h).await?;
    if !sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM agent_preferences m JOIN people p ON p.id=m.owner_id
            WHERE p.id=nullif($1,'')::uuid AND p.notice='demo-v2' AND p.joined>now()-interval '7 days' AND m.revision::text=$2)")
          .bind(&who).bind(v.revision).fetch_one(&pool).await?{return Err(conflict())}
    reserve(&pool, &who).await?;
    let client = reqwest::Client::builder()
        .user_agent("Build4Real-Local-Preview/1")
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(7))
        .build()
        .map_err(|_| unavailable())?;
    if let Some((pr_repo, number)) = pr {
        return check_pull_request(&client, &pr_repo, number).await.map(Json);
    }
    let mut response = client
        .get(format!("https://api.github.com/repos/{repo}"))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| unavailable())?;
    if response.status() != StatusCode::OK {
        return Err(unavailable());
    }
    let mut bytes = vec![];
    while let Some(part) = response.chunk().await.map_err(|_| unavailable())? {
        if bytes.len() + part.len() > 131072 {
            return Err(unavailable());
        }
        bytes.extend_from_slice(&part);
    }
    let data: Value = serde_json::from_slice(&bytes).map_err(|_| unavailable())?;
    summarize(&repo, &data).map(Json)
}
fn summarize(repo: &str, data: &Value) -> Result<Value, Fail> {
    if data["private"] != false
        || !data["full_name"]
            .as_str()
            .is_some_and(|n| n.eq_ignore_ascii_case(repo))
    {
        return Err(unavailable());
    }
    Ok(
        json!({"repository":data["full_name"],"language":data["language"].as_str().filter(|s|s.len()<=60),
        "archived":data["archived"]==true,"fork":data["fork"]==true}),
    )
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn public_repositories_only() {
        assert_eq!(
            repo_name("https://github.com/build4real/demo/").unwrap(),
            "build4real/demo"
        );
        for bad in [
            "a/b?x",
            "a/b#key",
            "https://x.test/a/b",
            "a/b/c",
            "a/..",
            "../a",
            "a/%2F",
            "a\\b/c",
            "a/b.git",
            "a:b/c",
            "a@b/c",
        ] {
            assert!(repo_name(bad).is_err())
        }
        let mut repo = json!({"private":false,"full_name":"Test/Repo","description":"private or untrusted","language":"Rust"});
        assert!(summarize("test/repo", &repo)
            .unwrap()
            .get("description")
            .is_none());
        assert!(summarize("other/project", &repo).is_err());
        repo["private"] = json!(true);
        assert!(summarize("test/repo", &repo).is_err());
    }

    #[test]
    fn merged_pull_request_proof() {
        assert_eq!(
            pr_ref("https://github.com/build4real/demo/pull/42").unwrap(),
            ("build4real/demo".to_string(), 42)
        );
        assert!(pr_ref("https://github.com/build4real/demo/pull/0").is_none());
        assert!(pr_ref("https://github.com/build4real/demo/pull/42/files").is_none());
        assert!(pr_ref("https://github.com/build4real/demo/issues/42").is_none());
        let mut pr = json!({
            "merged": true,
            "user": {"login": "octocat"},
            "merge_commit_sha": "a1b2c3d4e5f67890",
            "changed_files": 4,
            "base": {"repo": {"private": false, "full_name": "Build4Real/Demo", "language": "Rust", "archived": false, "fork": false}}
        });
        let summary = summarize_pr("build4real/demo", 42, &pr).unwrap();
        assert_eq!(summary["merged"], json!(true));
        assert_eq!(summary["author"], json!("octocat"));
        assert_eq!(summary["changed_files"], json!(4));
        assert_eq!(summary["language"], json!("Rust"));
        pr["merged"] = json!(false);
        assert!(summarize_pr("build4real/demo", 42, &pr).is_err());
    }
}
