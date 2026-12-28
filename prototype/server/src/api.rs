use super::*;
async fn location(tx: &mut sqlx::Transaction<'_,sqlx::Postgres>, value:&Value, key:&str, online:bool) -> Result<String, Fail> {
    let name=field(value,key,180)?;
    let hubs:Value=serde_json::from_str(include_str!("../../assets/hubs.json")).map_err(|_|bad())?;
    if hubs.get(&name).is_some() || (online && name=="Online") {return Ok(name);}
    let (scope,raw)=name.split_once(':').ok_or_else(bad)?;
    if !matches!(scope,"in"|"world"){return Err(bad());}
    let id=raw.parse::<i64>().ok().filter(|n|*n>0).ok_or_else(bad)?;
    let path=std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or_else(bad)?).join(if scope=="world"{"Build4Real/world.sqlite"}else{"Build4Real/india.sqlite"});
    use sqlx::Connection;
    let options=sqlx::sqlite::SqliteConnectOptions::new().filename(path).read_only(true);
    let mut db=sqlx::SqliteConnection::connect_with(&options).await?;
    let sql=if scope=="world"{
        "SELECT name,country,NULLIF(region,''),lon,lat FROM cities WHERE id=? AND country!='IN'"
    }else{
        "SELECT p.name,r.name,d.name,p.lon,p.lat FROM places p JOIN regions r ON p.region=r.code
         LEFT JOIN districts d ON d.region=p.region AND d.code=p.district WHERE p.id=?"
    };
    let (place,region,district,lon,lat)=sqlx::query_as::<_,(String,String,Option<String>,f64,f64)>(sql)
        .bind(id).fetch_optional(&mut db).await?.ok_or_else(bad)?;
    if let Some(point)=hubs.get(&place) {
        if point[0].as_f64().is_some_and(|x|(x-lon).abs()<0.1) && point[1].as_f64().is_some_and(|y|(y-lat).abs()<0.1) {
            return Ok(place);
        }
    }
    let area=district.filter(|d| d!=&place).map(|d|format!(", {d}")).unwrap_or_default();
    let label=format!("{place}{area}, {region} · {id}");
    let stable=sqlx::query_scalar("INSERT INTO locality_hubs(label,geoname_id,lon,lat) VALUES($1,$2,$3,$4)
      ON CONFLICT(geoname_id) DO UPDATE SET lon=excluded.lon,lat=excluded.lat RETURNING label")
      .bind(label).bind(id).bind(lon).bind(lat).fetch_one(&mut **tx).await?;
    Ok(stable)
}
pub async fn opportunities(State(pool): State<PgPool>) -> Result<Json<Value>, Fail> {
    let rows=sqlx::query_scalar::<_,Value>(r#"
        SELECT COALESCE(jsonb_agg(jsonb_build_object('name',s.name,'city',s.city,
         'point',(SELECT jsonb_build_array(lon,lat) FROM locality_hubs WHERE label=s.city),
         'category',s.category,'organizer',s.organizer,'url',s.url,'deadline',s.deadline,
         'starts',s.starts,'reviewed',s.reviewed) ORDER BY s.deadline),'[]')
        FROM opportunities s JOIN people p ON p.id=s.owner_id
        WHERE s.state='approved' AND s.reviewed IS NOT NULL AND s.deadline>now()
        AND p.joined>now()-interval '7 days'
    "#).fetch_one(&pool).await?;
    Ok(Json(rows))
}
pub async fn directory(State(pool): State<PgPool>) -> Result<Json<Value>, Fail> {
    let rows=sqlx::query_scalar::<_,Value>(r#"
        SELECT COALESCE(jsonb_agg(jsonb_build_object('name',s.name,'city',s.city,
            'point',(SELECT jsonb_build_array(lon,lat) FROM locality_hubs WHERE label=s.city),
            'careers',s.careers,'reviewed',s.reviewed) || jsonb_strip_nulls(jsonb_build_object('sector',s.sector,'summary',s.summary,'website',s.website,'work_mode',s.work_mode)) ORDER BY s.name),'[]')
        FROM startups s JOIN people p ON p.id=s.owner_id
        WHERE s.state='approved' AND s.reviewed IS NOT NULL AND p.joined>now()-interval '7 days'
    "#).fetch_one(&pool).await?;
    Ok(Json(rows))
}
fn optional_text(v: &Value, key: &str, max: usize) -> Result<Option<String>, Fail> {
    if v[key].is_null() || v[key].as_str().is_some_and(|s| s.trim().is_empty()) {
        return Ok(None);
    }
    let text = field(v, key, max)?;
    if text.chars().any(|c| c.is_control() && !(key=="summary" && matches!(c, '\n' | '\r'))) {
        return Err(bad());
    }
    Ok(Some(text))
}
fn career_url(raw: String) -> Result<String, Fail> {
    let url=reqwest::Url::parse(&raw).map_err(|_|bad())?;
    let host=url.domain().ok_or_else(bad)?;
    if !raw.starts_with("https://") || !raw.is_ascii() || raw.contains(['@','\\'])
        || raw.chars().any(|c|c.is_control() || c.is_whitespace())
        || !host.contains('.') || host.split('.').any(|label| label.is_empty() || label.starts_with("xn--")
            || label.starts_with('-') || label.ends_with('-') || !label.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'-'))
        || [".local",".localhost",".internal",".home",".lan"].iter().any(|s|host.ends_with(s))
        || url.port().is_some() || url.query().is_some() || url.fragment().is_some()
        || url.password().is_some() || !url.username().is_empty() {
        return Err(Fail(StatusCode::BAD_REQUEST,"Use a public HTTPS page without credentials, tracking parameters or fragments."));
    }
    Ok(url.to_string())
}
pub async fn openings(State(pool): State<PgPool>) -> Result<Json<Value>, Fail> {
    let rows = sqlx::query_scalar::<_, Value>(r#"
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id',p.id,'revision',p.revision,'name',p.name,'task',p.first_task,
            'skill',p.skill,'minutes',p.minutes,'brief',p.brief,'done',p.done,
            'point',(SELECT jsonb_build_array(lon,lat) FROM locality_hubs WHERE label=p.hub),
            'owner',o.alias,'hub',p.hub) ORDER BY p.created DESC,p.id),'[]')
        FROM projects p JOIN people o ON o.id=p.owner_id
        WHERE p.stage='open' AND o.joined>now()-interval '7 days'
    "#).fetch_one(&pool).await?;
    Ok(Json(rows))
}
pub(super) async fn identity(pool: &PgPool, h: &HeaderMap) -> Result<String, Fail> {
    Ok(auth::session(pool,h).await?.map(|s|s.owner).unwrap_or_default())
}
fn field(v: &Value, name: &str, max: usize) -> Result<String, Fail> {
    v[name]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.chars().count() <= max && !s.contains('\0'))
        .map(str::to_owned)
        .ok_or_else(bad)
}
#[derive(serde::Deserialize)]
pub(super) struct BoardOptions {
    #[serde(default)]
    community_only: bool,
}
pub async fn board(State(pool): State<PgPool>, h: HeaderMap, axum::extract::Query(opts):axum::extract::Query<BoardOptions>) -> Result<Json<Value>, Fail> {
    let who = identity(&pool, &h).await?;
    let info=sqlx::query_scalar::<_,Value>(r#"WITH people AS (SELECT * FROM people WHERE joined>now()-interval '7 days'),
 me AS (SELECT (SELECT id FROM people WHERE id=nullif($1,'')::uuid) u)
 SELECT jsonb_build_object(
 'eventTeams',COALESCE((SELECT jsonb_agg(jsonb_build_object(
 'id',t.id,'title',t.title,'capacity',t.capacity,'milestone',t.milestone,
 'lead',o.alias,'mine',t.owner_id=me.u,
 'invite',CASE WHEN t.owner_id=me.u THEN t.invite END,
 'members',COALESCE((SELECT jsonb_agg(jsonb_build_object('alias',a.alias,'role',m.role) ORDER BY a.alias,m.member)
 FROM event_members m JOIN people a ON a.id=m.member WHERE m.team=t.id),'[]')) ORDER BY t.id)
 FROM event_teams t JOIN people o ON o.id=t.owner_id
 WHERE t.owner_id=me.u OR EXISTS(SELECT 1 FROM event_members m WHERE m.team=t.id AND m.member=me.u)),'[]'),
 'submissions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'category',category,'city',city,'deadline',deadline,'state',CASE WHEN deadline<=now() THEN 'expired' ELSE state END) ORDER BY submitted DESC) FROM opportunities WHERE owner_id=me.u),'[]'),
 'startup',(SELECT jsonb_build_object('id',id,'name',name,'city',city,'careers',careers,'state',state,'sector',sector,'summary',summary,'website',website,'work_mode',work_mode) FROM startups WHERE owner_id=me.u),
 'profile',(SELECT jsonb_build_object('alias',alias,'skills',skills,'availability',availability,'sharing',sharing,'expires',joined+interval '7 days','automatic',notice='demo-v2',
   'workspaceView',workspace_view,'workspaceRevision',workspace_revision) FROM people WHERE id=me.u),
 'builders',COALESCE((SELECT jsonb_agg(jsonb_build_object('alias',alias,'skills',skills,'availability',availability)) FROM people WHERE sharing AND joined>now()-interval '7 days'),'[]'),
 'projects',COALESCE((SELECT jsonb_agg(row_data ORDER BY dt DESC) FROM (
 SELECT p.created dt,jsonb_build_object('id',p.id,'name',p.name,'brief',p.brief,'task',p.first_task,'skill',p.skill,'minutes',p.minutes,'done',p.done,'stage',p.stage,'revision',p.revision,
 'owner',o.alias,'mine',coalesce(p.owner_id=me.u,false),
 'hub',CASE WHEN p.owner_id=me.u OR (p.stage='open' AND o.joined>now()-interval '7 days') THEN p.hub END,
 'requests',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'alias',a.alias,'note',r.note,'state',r.state,'evidence',r.evidence,'credit',r.public_credit)) FROM requests r JOIN people a ON a.id=r.applicant WHERE r.project_id=p.id AND (r.applicant=me.u OR p.owner_id=me.u)),'[]'),
 'updates',COALESCE((SELECT jsonb_agg(jsonb_build_object('alias',a.alias,'note',z.note,'mine',z.author_id=me.u) ORDER BY z.created) FROM updates z JOIN people a ON a.id=z.author_id WHERE z.project_id=p.id AND (p.owner_id=me.u OR EXISTS(SELECT 1 FROM requests r WHERE r.project_id=p.id AND r.applicant=me.u AND r.state='accepted'))),'[]'),
 'credit',(SELECT a.alias FROM requests r JOIN people a ON r.applicant=a.id WHERE p.stage='shipped' AND r.project_id=p.id AND r.state='accepted' AND r.public_credit)
 ) row_data FROM projects p JOIN people o ON p.owner_id=o.id WHERE p.stage!='paused' OR p.owner_id=me.u OR EXISTS(SELECT 1 FROM requests r WHERE r.applicant=me.u AND r.project_id=p.id)
 ) f),'[]'),
 'notices',COALESCE((SELECT jsonb_agg(jsonb_build_object('event',event,'project',project_id) ORDER BY created DESC) FROM receipts WHERE recipient=me.u AND project_id IN (SELECT p.id FROM projects p JOIN people o ON o.id=p.owner_id)),'[]')
 ) FROM me"#).bind(&who).fetch_one(&pool).await?;
    let mut info=info;
    if !who.is_empty() && !opts.community_only{
        info["referrals"]=sqlx::query_scalar::<_,Value>(include_str!("referrals.sql"))
          .bind(&who).fetch_optional(&pool).await?.unwrap_or(Value::Null);
    }
    Ok(Json(info))
}
pub async fn action(
    State(pool): State<PgPool>,
    h: HeaderMap,
    Json(v): Json<Value>,
) -> Result<Response, Fail> {
    guard(&h)?;
    let op = field(&v, "op", 30)?;
    let who = identity(&pool, &h).await?;
    if op == "start" {
        if !who.is_empty() || v["adult"] != true || v["consent"] != true {
            return Err(bad());
        }
        let alias = field(&v, "alias", 40)?;
        let token = sqlx::query_scalar::<_, String>(
            "SELECT gen_random_uuid()::text||gen_random_uuid()::text",
        )
        .fetch_one(&pool)
        .await?;
        sqlx::query(
            "WITH created AS (
              INSERT INTO people(alias,session_hash,notice) VALUES($1,sha256(convert_to($2,'UTF8')),'demo-v2')
              RETURNING id,session_hash,joined
             ) INSERT INTO account_sessions(owner_id,session_hash,device,expires)
             SELECT id,session_hash,$3,joined+interval '7 days' FROM created",
        )
        .bind(alias)
        .bind(&token)
        .bind(auth::device(&h))
        .execute(&pool)
        .await?;
        return Ok((
            [(
                "set-cookie",
                format!("b4r_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800"),
            )],
            Json(json!({"ok":true})),
        )
            .into_response());
    }
    if who.is_empty() {
        return Err(Fail(
            StatusCode::UNAUTHORIZED,
            "Start a demo profile to continue.",
        ));
    }
    let mut tx = pool.begin().await?;
    auth::guard_write(&mut tx,&who,&h,op=="delete").await?;
    let mut id = String::new();
    match op.as_str() {
        "team_create" | "team_join" | "team_preview" | "team_rotate" | "team_leave" | "team_close" | "team_goal" => {
            if op!="team_preview" && v["confirm"]!=true{return Err(bad())}
            if op=="team_create" {
                let limit=v["capacity"].as_i64().filter(|n|(2..=12).contains(n)).ok_or_else(bad)?;
                id=sqlx::query_scalar("INSERT INTO event_teams(owner_id,title,capacity)
                    SELECT $1::uuid,$2,$3 WHERE (SELECT count(*) FROM event_teams WHERE owner_id=$1::uuid)<10 RETURNING id::text")
                    .bind(&who).bind(field(&v,"title",120)?).bind(limit as i32).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
            }else if matches!(op.as_str(),"team_join"|"team_preview"){
                let code=field(&v,"invite",36)?;
                let (key,title,lead,capacity)=sqlx::query_as::<_,(String,String,String,i32)>(
                    "SELECT t.id::text,t.title,p.alias,t.capacity FROM event_teams t JOIN people p ON p.id=t.owner_id
                    WHERE t.invite::text=$1 AND t.owner_id<>$2::uuid AND p.joined>now()-interval '7 days' FOR UPDATE OF t")
                    .bind(code).bind(&who).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
                if op=="team_preview" {
                    return Ok(Json(json!({"id":key,"title":title,"lead":lead,"capacity":capacity})).into_response())
                }
                if field(&v,"id",36)?!=key{return Err(conflict())}
                id=sqlx::query_scalar("INSERT INTO event_members(team,member,role)
                    SELECT $1::uuid,$2::uuid,$3 WHERE (SELECT count(*) FROM event_members WHERE team=$1::uuid)<$4
                    AND (SELECT count(*) FROM event_members WHERE member=$2::uuid)<20
                    ON CONFLICT DO NOTHING RETURNING team::text")
                    .bind(key).bind(&who).bind(field(&v,"role",60)?).bind(capacity-1).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
            }else{
                id=field(&v,"id",36)?;
                let sql=match op.as_str(){
                    "team_leave"=>"DELETE FROM event_members WHERE team::text=$1 AND member=$2::uuid",
                    "team_close"=>"DELETE FROM event_teams WHERE id::text=$1 AND owner_id=$2::uuid",
                    "team_rotate"=>"UPDATE event_teams SET invite=gen_random_uuid() WHERE id::text=$1 AND owner_id=$2::uuid",
                    _=>"UPDATE event_teams SET milestone=$3 WHERE id::text=$1 AND owner_id=$2::uuid",
                };
                let mut query=sqlx::query(sql).bind(&id).bind(&who);
                if op=="team_goal"{query=query.bind(field(&v,"milestone",250)?)}
                if query.execute(&mut *tx).await?.rows_affected()!=1{return Err(conflict())}
            }
        }
        "load_plan" | "save_plan" => {
            sqlx::query("INSERT INTO private_plans(owner_id,entries) VALUES($1::uuid,'[]') ON CONFLICT DO NOTHING")
                .bind(&who).execute(&mut *tx).await?;
            if op=="save_plan" {
                let revision=field(&v,"revision",36)?;
                let rows=v["entries"].as_array().ok_or_else(bad)?;
                if v["confirm"]!=true || rows.len()>100 || v["entries"].to_string().len()>60000 {
                    return Err(bad());
                }
                for row in rows {
                    let fields=row.as_object().ok_or_else(bad)?;
                    for (key,value) in fields {
                        let limit=match key.as_str(){
                            "url"=>2048,"title"|"detail"|"note"=>500,"city"=>120,"status"|"kind"=>40,"due"=>10,_=>return Err(bad())
                        };
                        if value.as_str().is_none_or(|s|s.chars().count()>limit||s.contains('\0')){return Err(bad())}
                    }
                    field(row,"title",500)?;
                    if !matches!(row["kind"].as_str(),Some("job"|"company"|"event"|"project")){return Err(bad())}
                    let url=field(row,"url",2048)?;
                    if !(url.starts_with("https://")||url.starts_with("#projects/")){return Err(bad())}
                }
                let updated=sqlx::query("UPDATE private_plans SET entries=$1,revision=gen_random_uuid() WHERE owner_id=$2::uuid AND revision::text=$3")
                    .bind(&v["entries"]).bind(&who).bind(revision).execute(&mut *tx).await?;
                if updated.rows_affected()!=1{return Err(Fail(StatusCode::CONFLICT,"Plan changed. Restore before saving."))}
            }
            let plan=sqlx::query_scalar::<_,Value>("SELECT jsonb_build_object('revision',revision,'entries',entries) FROM private_plans WHERE owner_id=$1::uuid")
                .bind(&who).fetch_one(&mut *tx).await?;
            tx.commit().await?;
            return Ok(Json(plan).into_response());
        }
        "workspace_view" => {
            let view = field(&v,"view",16)?;
            if v["confirm"] != true || !matches!(view.as_str(),"overview"|"jobs"|"offers"|"inbox"|"projects"|"startup")
                || v.as_object().ok_or_else(bad)?.keys().any(|key|!matches!(key.as_str(),"op"|"view"|"revision"|"confirm")){
                return Err(bad());
            }
            let revision = v["revision"].as_i64().filter(|n| (0..i32::MAX as i64).contains(n)).ok_or_else(bad)?;
            let updated=sqlx::query("UPDATE people SET workspace_view=$1,workspace_revision=workspace_revision+1
                WHERE id=$2::uuid AND workspace_revision=$3")
               .bind(view).bind(&who).bind(revision as i32).execute(&mut *tx).await?;
            if updated.rows_affected()!=1{
                return Err(Fail(StatusCode::CONFLICT,"Your opening view changed in another session. Refresh before saving."));
            }
        }
        "save_skill" | "add_skill_note" | "delete_skill" | "toggle_skill" | "edit_profile" |
        "set_tool" | "edit_note" | "delete_note" | "revoke_answer" |
        "save_schedule" | "pause_schedule" | "remove_schedule" | "read_alerts" |
        "agent_memory" | "set_matching" | "forget_memory" | "offer_referral" | "stop_offer" | "request_referral" | "approve_referral" | "close_referral" | "referral_note" | "respond_screening" |
        "block_referral" | "unblock_referral" | "report_referral" | "referral_progress" => {
            id=referral_action(&mut tx,&who,&op,&v).await?;
        }
        "submit_event" => {
            let city=location(&mut tx,&v,"city",true).await?;
            let category=field(&v,"category",32)?;
            if v["confirm"]!=true ||
                !matches!(category.as_str(),"Hackathon"|"Competition"|"Meetup"|"Workshop"|"Grant"|"Fellowship"|"Internship"|"Job"|"Conference"|"Open source") {return Err(bad());}
            let deadline=v["deadline"].as_i64().filter(|d|(1..=4102444800).contains(d)).ok_or_else(bad)?;
            let starts=if v["starts"].is_null(){None}else{Some(v["starts"].as_i64().filter(|d|(deadline..=4102444800).contains(d)).ok_or_else(bad)?)};
            let url=career_url(field(&v,"url",300)?)?;
            id=sqlx::query_scalar("INSERT INTO opportunities(owner_id,name,city,category,organizer,url,deadline,starts) SELECT $1::uuid,$2,$3,$4,$5,$6,to_timestamp($7),to_timestamp($8) WHERE to_timestamp($7)>now() ON CONFLICT DO NOTHING RETURNING id::text")
                .bind(&who).bind(field(&v,"name",100)?).bind(city).bind(category).bind(field(&v,"organizer",80)?)
                .bind(url).bind(deadline as f64).bind(starts.map(|d|d as f64)).fetch_optional(&mut *tx).await?
                .ok_or(Fail(StatusCode::CONFLICT,"Check that the deadline is in the future and this link is new."))?;
        }
        "withdraw_event" => {
            id=field(&v,"id",36)?;
            let result=sqlx::query("DELETE FROM opportunities WHERE owner_id=$1::uuid AND id::text=$2")
                .bind(&who).bind(&id).execute(&mut *tx).await?;
            if result.rows_affected()!=1{return Err(conflict());}
        }
        "submit_startup" => {
            let city=location(&mut tx,&v,"city",false).await?;
            let name=field(&v,"name",70)?;
            if v["confirm"]!=true || name.chars().any(char::is_control){return Err(bad());}
            let url=career_url(field(&v,"careers",300)?)?;
            let sector=optional_text(&v,"sector",60)?;
            let summary=optional_text(&v,"summary",240)?;
            let website=optional_text(&v,"website",300)?.map(career_url).transpose()?;
            let mode=optional_text(&v,"work_mode",12)?;
            if !matches!(mode.as_deref(), None | Some("Hybrid" | "Remote" | "On-site")) {
                return Err(bad());
            }
            id=sqlx::query_scalar("INSERT INTO startups(owner_id,name,city,careers,sector,summary,website,work_mode) VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id::text")
                .bind(&who).bind(name).bind(city).bind(url).bind(sector).bind(summary).bind(website).bind(mode).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
        }
        "withdraw_startup" => {
            id=field(&v,"id",36)?;
            let result=sqlx::query("DELETE FROM startups WHERE owner_id=$1::uuid AND id::text=$2")
                .bind(&who).bind(&id).execute(&mut *tx).await?;
            if result.rows_affected()!=1{return Err(conflict());}
        }
        "profile" => {
            sqlx::query("UPDATE people SET skills=$1,availability=$2,sharing=$3 WHERE id=$4::uuid")
                .bind(field(&v, "skills", 100)?)
                .bind(field(&v, "availability", 60)?)
                .bind(v["sharing"] == true)
                .bind(&who)
                .execute(&mut *tx)
                .await?;
        }
        "delete" => {
            if v["confirm"] != true {
                return Err(bad());
            }
            sqlx::query("UPDATE projects SET stage='open',revision=revision+1 WHERE stage IN ('active','review') AND id IN(SELECT project_id FROM requests WHERE applicant=$1::uuid AND state='accepted')").bind(&who).execute(&mut *tx).await?;
            sqlx::query("DELETE FROM people WHERE id=$1::uuid")
                .bind(&who)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;
            return Ok((
                [(
                    "set-cookie",
                    "b4r_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
                )],
                Json(json!({"ok":true})),
            )
                .into_response());
        }
        "create" => {
            let minutes = v["minutes"]
                .as_i64()
                .filter(|n| (1..=10080).contains(n))
                .ok_or_else(bad)?;
            if v["publish"] != true {
                return Err(bad());
            }
            id=sqlx::query_scalar("INSERT INTO projects(owner_id,name,brief,first_task,skill,minutes,done) VALUES ($1::uuid,$2,$3,$4,$5,$6,$7) RETURNING id::text").bind(&who).bind(field(&v,"name",70)?).bind(field(&v,"brief",500)?).bind(field(&v,"task",120)?).bind(field(&v,"skill",40)?).bind(minutes as i32).bind(field(&v,"done",250)?).fetch_one(&mut *tx).await?;
        }
        _ => {
            id = field(&v, "id", 36)?;
            let (owner, stage, rev) = sqlx::query_as::<_, (String, String, i32)>(
                "SELECT owner_id::text,stage,revision FROM projects WHERE id::text=$1 AND EXISTS(SELECT 1 FROM people WHERE id=owner_id AND joined>now()-interval '7 days') FOR UPDATE",
            )
            .bind(&id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or_else(conflict)?;
            let mine = who == owner;
            if v["revision"].as_i64() != Some(rev as i64) {
                return Err(conflict());
            }
            let member=sqlx::query_scalar::<_,String>("SELECT applicant::text FROM requests WHERE project_id=$1::uuid AND state='accepted'").bind(&id).fetch_optional(&mut *tx).await?.unwrap_or_default();
            let mut next = None;
            match op.as_str() {
                "hub" if mine => {
                    let hub = if v.get("hub")==Some(&Value::Null) {
                        None
                    } else {
                        let city=location(&mut tx,&v,"hub",false).await?;
                        if stage!="open" || v["confirm"]!=true {return Err(bad());}
                        Some(city)
                    };
                    sqlx::query("UPDATE projects SET hub=$1,revision=revision+1 WHERE id=$2::uuid")
                        .bind(hub).bind(&id).execute(&mut *tx).await?;
                }
                "apply" if !mine && stage == "open" && v["confirm"] == true => {
                    let n=sqlx::query("INSERT INTO requests(project_id,applicant,note) VALUES($1::uuid,$2::uuid,$3) ON CONFLICT DO NOTHING").bind(&id).bind(&who).bind(field(&v,"note",400)?).execute(&mut *tx).await?;
                    if n.rows_affected() != 1 {
                        return Err(conflict());
                    }
                }
                "withdraw" if !mine => {
                    let n=sqlx::query("DELETE FROM requests WHERE applicant=$1::uuid AND project_id=$2::uuid AND state IN ('pending','declined')").bind(&who).bind(&id).execute(&mut *tx).await?;
                    if n.rows_affected() != 1 {
                        return Err(conflict());
                    }
                }
                "pause" if mine && stage == "open" => next = Some("paused"),
                "resume" if mine && stage == "paused" => next = Some("open"),
                "accept" | "decline" if mine && stage == "open" => {
                    let decision = if op == "accept" {
                        "accepted"
                    } else {
                        "declined"
                    };
                    let person=sqlx::query_scalar::<_,String>("UPDATE requests SET state=$1 WHERE id::text=$2 AND project_id=$3::uuid AND state='pending' AND EXISTS(SELECT 1 FROM people WHERE id=applicant AND joined>now()-interval '7 days') RETURNING applicant::text").bind(decision).bind(field(&v,"request",36)?).bind(&id).fetch_optional(&mut *tx).await?.ok_or_else(conflict)?;
                    if op == "accept" {
                        sqlx::query("UPDATE requests SET state='declined' WHERE project_id=$1::uuid AND state='pending'").bind(&id).execute(&mut *tx).await?;
                        next = Some("active");
                    }
                    sqlx::query("INSERT INTO receipts(recipient,project_id,event) VALUES($1::uuid,$2::uuid,$3) ON CONFLICT DO NOTHING").bind(person).bind(&id).bind(decision).execute(&mut *tx).await?;
                }
                "update"
                    if (mine || member == who) && matches!(stage.as_str(), "active" | "review") =>
                {
                    sqlx::query("INSERT INTO updates(project_id,author_id,note) VALUES($1::uuid,$2::uuid,$3)").bind(&id).bind(&who).bind(field(&v,"note",500)?).execute(&mut *tx).await?;
                    // Deliver only an invalidation after commit. The browser must
                    // reauthenticate to read the private project discussion.
                    for recipient in [&owner, &member] {
                        if !recipient.is_empty() {
                            sqlx::query("SELECT pg_notify('b4r_referrals',$1)")
                                .bind(recipient)
                                .execute(&mut *tx)
                                .await?;
                        }
                    }
                }
                "submit" if member == who && stage == "active" => {
                    sqlx::query("UPDATE requests SET evidence=$1 WHERE project_id=$2::uuid AND state='accepted'").bind(field(&v,"evidence",500)?).bind(&id).execute(&mut *tx).await?;
                    next = Some("review");
                }
                "revise" if mine && stage == "review" => next = Some("active"),
                "ship" if mine && stage == "review" => {
                    next = Some("shipped");
                    // Close Platform 3 -> Platform 1 loop: record verified shipped work
                    // into the contributor's skill_projects when they have an active
                    // referral profile (respecting b4r_app least-privilege permissions).
                    if !member.is_empty() {
                        let inserted = sqlx::query(r#"
                            INSERT INTO skill_projects(owner_id,skill,years,project,source,repository,evidence,enabled)
                            SELECT m.owner_id, p.skill, GREATEST(m.years, 1),
                              left('Shipped Build4Real project "' || p.name || '": ' || p.first_task || COALESCE(' — Evidence: ' || r.evidence, ''), 500),
                              'project', NULL,
                              jsonb_build_object('ownership', left('Shipped verified Build4Real project "' || p.name || '" (' || p.done || ')', 400)),
                              true
                            FROM projects p
                            JOIN requests r ON r.project_id = p.id AND r.state = 'accepted'
                            JOIN agent_preferences m ON m.owner_id = r.applicant
                            WHERE p.id = $1::uuid
                              AND lower(m.skill) <> lower(p.skill)
                              AND NOT EXISTS (SELECT 1 FROM skill_projects s WHERE s.owner_id = m.owner_id AND lower(s.skill) = lower(p.skill))
                              AND (SELECT count(*) FROM skill_projects s WHERE s.owner_id = m.owner_id) < 8
                            ON CONFLICT (owner_id, skill) DO NOTHING
                        "#)
                        .bind(&id)
                        .execute(&mut *tx)
                        .await?;
                        if inserted.rows_affected() == 1 {
                            sqlx::query("UPDATE scout_schedules SET next_at=now() WHERE owner_id=$1::uuid AND NOT paused")
                                .bind(&member)
                                .execute(&mut *tx)
                                .await?;
                        }
                    }
                }
                "credit" if member == who && stage == "shipped" => {
                    sqlx::query("UPDATE requests SET public_credit=$1 WHERE project_id=$2::uuid AND state='accepted'").bind(v["share"]==true).bind(&id).execute(&mut *tx).await?;
                }
                _ => return Err(conflict()),
            }
            if let Some(state) = next {
                sqlx::query("UPDATE projects SET stage=$1,revision=revision+1 WHERE id=$2::uuid")
                    .bind(state)
                    .bind(&id)
                    .execute(&mut *tx)
                    .await?;
            }
        }
    }
    tx.commit().await?;
    Ok(Json(json!({"ok":true,"id":id})).into_response())
}

async fn referral_action(tx:&mut sqlx::Transaction<'_,sqlx::Postgres>,who:&str,op:&str,v:&Value)->Result<String,Fail>{
    if v["confirm"]!=true{return Err(bad())}
    let active=sqlx::query_scalar::<_,bool>("SELECT referral_hold FROM people WHERE id=$1::uuid AND notice='demo-v2' AND joined>now()-interval '7 days' FOR NO KEY UPDATE")
        .bind(who).fetch_optional(&mut **tx).await?;
    let restricted=active.ok_or_else(conflict)?;
    if matches!(op,"save_skill"|"add_skill_note"|"delete_skill"|"toggle_skill"){
        return skills::change(tx,who,v).await;
    }
    if matches!(op,"save_schedule"|"pause_schedule"|"remove_schedule"|"read_alerts"){
        return scouts::action(tx,who,v).await;
    }
    if matches!(op,"set_tool"|"edit_note"|"delete_note"|"revoke_answer"){
        return screening::change_access(tx,who,v).await;
    }
    if restricted && !matches!(op,"agent_memory"|"edit_profile"|"set_matching"|"forget_memory"|"unblock_referral"){return Err(conflict())}
    let years=||v["years"].as_i64().filter(|n|(0..=80).contains(n)).map(|n|n as i32).ok_or_else(bad);
    let text=|name:&str,max|optional_text(v,name,max)?.ok_or_else(bad);
    let jobs:Value=serde_json::from_str(include_str!("../../assets/roles.json")).map_err(|_|bad())?;
    let valid_skill=|skill:&str|jobs.as_array().is_some_and(|rows|rows.iter().any(|r|r["skills"].as_array().is_some_and(|a|a.iter().any(|s|s==skill))));
    if op=="set_matching"{
        let paused=v["paused"].as_bool().ok_or_else(bad)?;
        return sqlx::query_scalar("UPDATE agent_preferences SET paused=$3,revision=gen_random_uuid()
          WHERE owner_id=$1::uuid AND revision::text=$2 AND paused<>$3 RETURNING revision::text")
          .bind(who).bind(field(v,"revision",36)?).bind(paused)
          .fetch_optional(&mut **tx).await?.ok_or_else(conflict)
    }
    if matches!(op,"agent_memory"|"edit_profile"|"forget_memory"){
        let old=sqlx::query_as::<_,(String,bool,bool,bool,bool)>(
            "SELECT revision::text,paused,allow_jobs,allow_referrals,allow_drafts FROM agent_preferences WHERE owner_id=$1::uuid"
        ).bind(who).fetch_optional(&mut **tx).await?;
        if old.as_ref().map(|record|record.0.as_str())!=v["revision"].as_str(){return Err(conflict())}
        let (_,paused,jobs,referrals,drafts)=old.unwrap_or_else(||(String::new(),false,true,true,true));
        if op!="edit_profile"{
            sqlx::query("DELETE FROM agent_preferences WHERE owner_id::text=$1").bind(who).execute(&mut **tx).await?;
        }
        if op=="forget_memory"{return Ok(String::new())}
        let skill=text("skill",60)?;
        if !valid_skill(&skill) && !sqlx::query_scalar::<_,bool>(
            "SELECT EXISTS(SELECT 1 FROM current_referral_roles WHERE $1=ANY(skills))
                OR EXISTS(SELECT 1 FROM agent_preferences WHERE owner_id=$2::uuid AND skill=$1)")
            .bind(&skill).bind(who).fetch_one(&mut **tx).await? {return Err(bad())}
        let mut evidence=json!({});
        for topic in screening::TOPICS {
            if let Some(answer)=optional_text(v,topic,400)? {
                evidence[topic]=Value::String(answer);
            }
        }
        if op=="edit_profile"{
            let keys=["op","revision","confirm","replace","interest","skill","years","project","testing","debugging","ownership"];
            if v.as_object().ok_or_else(bad)?.keys().any(|k|!keys.contains(&k.as_str()))
              || screening::TOPICS.iter().any(|k|!v[*k].is_string()) {return Err(bad())}
            let changed=sqlx::query_scalar::<_,String>(r#"UPDATE agent_preferences m SET
                interest=$3,years=$4,skill=$5,project=$6,evidence=$7,revision=gen_random_uuid()
                WHERE owner_id=$1::uuid AND revision::text=$2
                  AND ((m.years,m.skill,m.project) IS DISTINCT FROM ($4,$5,$6))=$8
                  AND NOT EXISTS (SELECT 1 FROM skill_projects s
                    WHERE s.owner_id=m.owner_id AND lower(s.skill)=lower($5))
                RETURNING revision::text"#)
              .bind(who).bind(field(v,"revision",36)?).bind(text("interest",80)?)
              .bind(years()?).bind(skill).bind(text("project",400)?).bind(evidence)
              .bind(v["replace"].as_bool().ok_or_else(bad)?)
              .fetch_optional(&mut **tx).await?.ok_or_else(conflict)?;
            sqlx::query("UPDATE scout_schedules SET next_at=now() WHERE owner_id=$1::uuid AND NOT paused")
                .bind(who).execute(&mut **tx).await?;
            return Ok(changed)
        }
        return sqlx::query_scalar("INSERT INTO agent_preferences(owner_id,interest,years,skill,project,evidence,paused,allow_jobs,allow_referrals,allow_drafts) VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING revision::text")
          .bind(who).bind(text("interest",80)?).bind(years()?).bind(skill).bind(text("project",400)?).bind(evidence).bind(paused)
          .bind(jobs).bind(referrals).bind(drafts).fetch_one(&mut **tx).await.map_err(Into::into)
    }
    if op=="offer_referral"{
        let job=text("job",320)?;
        let skill=text("skill",60)?;
        let topic=optional_text(v,"topic",16)?;
        if topic.as_deref().is_some_and(|s|!screening::TOPICS.contains(&s)){return Err(bad())}
        if let Some(key)=optional_text(v,"listing_key",200)?{
            return sqlx::query_scalar(r#"INSERT INTO referral_offers(provider,job,skill,minimum,topic,listing_key,listing_url)
                SELECT $1::uuid,c.job,$3,$4,$5,c.key,c.url FROM current_referral_roles c
                WHERE c.key=$6 AND c.job=$2 AND $3=ANY(c.skills)
                  AND $4>=coalesce(c.min_years,0) AND $4<=coalesce(c.max_years,80)
                ON CONFLICT DO NOTHING RETURNING id::text"#)
                .bind(who).bind(job).bind(skill).bind(years()?).bind(topic).bind(key)
                .fetch_optional(&mut **tx).await?.ok_or_else(conflict)
        }
        let row=jobs.as_array().and_then(|rows|rows.iter().find(|r|format!("{} · {} · {}",r["company"].as_str().unwrap_or(""),r["role"].as_str().unwrap_or(""),r["city"].as_str().unwrap_or(""))==job)).ok_or_else(bad)?;
        if !row["skills"].as_array().is_some_and(|a|a.iter().any(|s|s==&skill)){return Err(bad())}
        return sqlx::query_scalar("INSERT INTO referral_offers(provider,job,skill,minimum,topic) VALUES($1::uuid,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id::text")
          .bind(who).bind(job).bind(skill).bind(years()?).bind(topic).fetch_optional(&mut **tx).await?.ok_or_else(conflict)
    }
    let id=field(v,"id",36)?;
    if matches!(op,"block_referral"|"unblock_referral"|"report_referral"|"referral_progress"){
        return safety::action(tx,who,op,&id,v).await;
    }
    if op=="respond_screening"{
        return screening::respond(tx,who,&id,v).await;
    }
    if op=="request_referral"{
        let revision=field(v,"revision",36)?;
        let record=match v.get("record"){None=>None,Some(_)=>Some(field(v,"record",36)?)};
        if v.as_object().ok_or_else(bad)?.keys().any(|k|!["op","id","revision","confirm","record"].contains(&k.as_str())){return Err(bad())}
        safety::lock_offer(tx,who,&id).await?;
        return sqlx::query_scalar(r#"INSERT INTO referral_threads(offer,seeker,skill_record,primary_version)
         SELECT o.id,p.owner_id,c.record,c.primary_version FROM referral_inventory o JOIN people b ON b.id=o.provider
         JOIN agent_preferences p ON p.owner_id::text=$1
         JOIN agent_capabilities c ON c.owner_id=p.owner_id AND c.record::text IS NOT DISTINCT FROM $4::text
         WHERE o.id::text=$2 AND p.revision::text=$3 AND p.owner_id<>o.provider AND o.skill=c.skill
         AND c.enabled AND o.available AND NOT p.paused AND p.allow_referrals AND c.years>=greatest(o.minimum,o.min_years)
         AND c.years<=coalesce(o.max_years,80) AND position(lower(p.interest) in lower(o.job))>0
         AND NOT b.referral_hold AND NOT referral_blocked(p.owner_id,o.provider)
         AND b.joined>now()-interval '7 days' ON CONFLICT DO NOTHING RETURNING id::text"#)
         .bind(who).bind(id).bind(revision).bind(record).fetch_optional(&mut **tx).await?.ok_or_else(conflict)
    }
    if op=="referral_note" {
        let request_id = match v.get("requestId") {
            None => None,
            Some(_) => {
                let key = field(v,"requestId",36)?;
                if key.len()!=36 || !key.bytes().enumerate().all(|(i,b)| {
                    if matches!(i,8|13|18|23) { b==b'-' } else { b.is_ascii_hexdigit() }
                }) { return Err(bad()) }
                Some(key)
            }
        };
        return sqlx::query_scalar(include_str!("send_referral_note.sql"))
            .bind(who).bind(&id).bind(text("body",500)?).bind(request_id)
            .fetch_optional(&mut **tx).await?.ok_or_else(conflict)
    }
    let result=match op{
      "stop_offer"=>sqlx::query("DELETE FROM referral_offers WHERE provider::text=$1 AND id::text=$2").bind(who).bind(&id).execute(&mut **tx).await?,
      "close_referral"=>sqlx::query("DELETE FROM referral_threads t USING referral_offers o WHERE t.offer=o.id AND $1 IN (t.seeker::text,o.provider::text) AND t.id::text=$2").bind(who).bind(&id).execute(&mut **tx).await?,
      "approve_referral"=>sqlx::query(r#"UPDATE referral_threads t SET seeker_ok=t.seeker_ok OR t.seeker::text=$1,provider_ok=t.provider_ok OR o.provider::text=$1
        FROM referral_inventory o,people a,people b WHERE o.id=t.offer AND t.id::text=$2 AND a.id=t.seeker AND b.id=o.provider
        AND o.available
        AND EXISTS (SELECT 1 FROM agent_capabilities p WHERE p.owner_id=t.seeker AND p.record IS NOT DISTINCT FROM t.skill_record
                    AND p.primary_version IS NOT DISTINCT FROM t.primary_version
                    AND p.years BETWEEN o.minimum AND coalesce(o.max_years,80))
        AND (o.topic IS NULL OR t.decision IS NOT NULL)
        AND least(a.joined,b.joined)>now()-interval '7 days'
        AND ((t.seeker::text=$1 AND NOT t.seeker_ok) OR (o.provider::text=$1 AND NOT t.provider_ok))"#).bind(who).bind(&id).execute(&mut **tx).await?,
      _=>return Err(bad())
    };
    if result.rows_affected()!=1{return Err(conflict())}
    Ok(id)
}


