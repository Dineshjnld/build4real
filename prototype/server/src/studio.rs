use super::*;

fn safe_string(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    !text.contains('\0')
        && ![
            "bearer ",
            "sk-proj-",
            "sk-svcacct-",
            "sk-or-",
            "sk-ant-",
            "otk_",
            "aiza",
            "gsk_",
            "-----begin private key",
            "github_pat_",
            "ghp_",
            "postgres://",
            "postgresql://",
        ]
        .iter()
        .any(|pattern| lower.contains(pattern))
}
fn label(text: &Value, limit: usize) -> bool {
    text.as_str()
        .is_some_and(|s| !s.trim().is_empty() && s.chars().count() <= limit && safe_string(s))
}
fn workflow(v: &Value) -> bool {
    let Some(nodes) = v["nodes"].as_array() else {
        return false;
    };
    if !v.as_object().is_some_and(|obj| obj.len() == 2)
        || !label(&v["name"], 54)
        || !(1..=16).contains(&nodes.len())
    {
        return false;
    }
    let mut ids = std::collections::HashSet::new();
    for node in nodes {
        if !node.as_object().is_some_and(|o| o.len() == 7)
            || !node["id"]
                .as_u64()
                .is_some_and(|id| id > 0 && id < 1000000 && ids.insert(id))
            || !label(&node["name"], 42)
            || !node["query"]
                .as_str()
                .is_some_and(|s| safe_string(s) && s.chars().count() <= 150)
            || !["x", "y"].iter().all(|&k| {
                node[k]
                    .as_f64()
                    .is_some_and(|v| (0.0..=4000.0).contains(&v))
            })
        {
            return false;
        }
        let Some(inputs) = node["inputs"].as_array() else {
            return false;
        };
        if inputs.len() > 15 || inputs.iter().any(|id| id.as_u64().is_none()) {
            return false;
        }
        match node["type"].as_str() {
            Some("roles" | "events" | "projects" | "knowledge") if inputs.is_empty() => (),
            Some("filter" | "approval" | "branch" | "result") if !inputs.is_empty() => (),
            Some("assistant") => (),
            _ => return false,
        }
    }
    let mut ready = std::collections::HashSet::new();
    while ready.len() < nodes.len() {
        let before = ready.len();
        for node in nodes {
            if node["inputs"]
                .as_array()
                .unwrap()
                .iter()
                .all(|v| ready.contains(&v.as_u64().unwrap()))
            {
                ready.insert(node["id"].as_u64().unwrap());
            }
        }
        if ready.len() == before {
            return false;
        }
    }
    true
}
fn valid(v: &Value) -> bool {
    v.as_object().is_some_and(|o| o.len() == 2)
        && v["version"] == 1
        && v["history"]
            .as_array()
            .is_some_and(|items| items.len() <= 5 && items.iter().all(workflow))
}
async fn transact(
    pool: &PgPool,
    headers: &HeaderMap,
    body: Option<Value>,
) -> Result<Json<Value>, Fail> {
    let user = auth::session(pool, headers).await?.ok_or(Fail(
        StatusCode::UNAUTHORIZED,
        "Create or sign in to a profile first.",
    ))?;
    let mut tx = pool.begin().await?;
    auth::guard_write(&mut tx, &user.owner, headers, false).await?;
    sqlx::query("SELECT set_config('b4r.studio_owner',$1,true)")
        .bind(&user.owner)
        .execute(&mut *tx)
        .await?;
    let result = if let Some(graph) = body {
        sqlx::query_scalar::<_,Value>("INSERT INTO studio_settings(owner_id,graph) VALUES($1::uuid,$2)
            ON CONFLICT(owner_id) DO UPDATE SET graph=excluded.graph,updated_at=now() RETURNING graph")
        .bind(&user.owner).bind(graph).fetch_one(&mut *tx).await?
    } else {
        sqlx::query_scalar::<_, Value>("SELECT graph FROM studio_settings WHERE owner_id=$1::uuid")
            .bind(&user.owner)
            .fetch_optional(&mut *tx)
            .await?
            .unwrap_or(Value::Null)
    };
    tx.commit().await?;
    Ok(Json(result))
}
pub(super) async fn read(State(pool): State<PgPool>, h: HeaderMap) -> Result<Json<Value>, Fail> {
    transact(&pool, &h, None).await
}
pub(super) async fn save(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Json<Value>, Fail> {
    guard(&h)?;
    if !valid(&body) || body.to_string().len() > 49152 {
        return Err(Fail(
            StatusCode::BAD_REQUEST,
            "Check workflow structure, remove credentials or shorten the document.",
        ));
    }
    transact(&pool, &h, Some(body)).await
}
