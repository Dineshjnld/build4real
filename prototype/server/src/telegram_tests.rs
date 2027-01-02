use super::*;

fn fixture() -> Bot {
    Bot {
        manager: format!("1:{}", hex::encode(random::<16>().unwrap())),
        name: "ManagerBot".into(),
        origin: "https://example.invalid".into(),
        secret: hex::encode(random::<32>().unwrap()),
        key: random::<32>().unwrap().to_vec(),
        client: reqwest::Client::new(),
        ready: AtomicBool::new(true),
        manages_bots: AtomicBool::new(true),
        fixture: Some("http://127.0.0.1:1".into()),
    }
}
#[test]
fn webhook_and_credential_bound_to_connection() {
    let bot = fixture();
    let mut h = HeaderMap::new();
    assert!(bot.verify("manager", &h).is_err());
    h.insert(
        "x-telegram-bot-api-secret-token",
        bot.hook("first").parse().unwrap(),
    );
    assert!(bot.verify("first", &h).is_ok());
    assert!(bot.verify("second", &h).is_err());
    let mut enc = bot.seal("first", "test").unwrap();
    assert_eq!(bot.open("first", &enc).unwrap(), "test");
    assert!(bot.open("second", &enc).is_err());
    enc[0] ^= 1;
    assert!(bot.open("first", &enc).is_err());
}
#[test]
fn private_humans_only() {
    let mut m = json!({"from":{"id":9,"is_bot":false},"chat":{"type":"private","id":9}});
    assert_eq!(private_actor(&m), Some(9));
    m["from"]["is_bot"] = json!(true);
    assert!(private_actor(&m).is_none());
    m["from"]["is_bot"] = json!(false);
    m["chat"]["type"] = json!("group");
    assert!(private_actor(&m).is_none());
    m["chat"]["type"] = json!("private");
    m["chat"]["id"] = json!(10);
    assert!(private_actor(&m).is_none());
}
#[tokio::test]
#[ignore = "Requires the disposable database from python prototype/db_integration_test.py --telegram"]
async fn two_managed_bots() {
    let db = std::env::var("B4R_FIXTURE_DB").unwrap();
    assert!(db.contains("@127.0.0.1:"));
    let pool = PgPool::connect(&db).await.unwrap();
    let mut cfg = fixture();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    cfg.fixture = Some(format!("http://{}", listener.local_addr().unwrap()));
    let bot = Arc::new(cfg);
    let names = Arc::new(std::sync::Mutex::new(std::collections::HashMap::<
        i64,
        String,
    >::new()));
    let registry = names.clone();
    let reject_next_delivery = Arc::new(AtomicBool::new(false));
    let reject_delivery = reject_next_delivery.clone();
    let (send, mut receive) = tokio::sync::mpsc::channel::<Value>(20);
    let mock = Router::new().route(
        "/{token}/{method}",
        post(
            move |Path((token, method)): Path<(String, String)>, Json(v): Json<Value>| {
                let names = registry.clone();
                let send = send.clone();
                let reject = reject_delivery.clone();
                async move {
                    let result = match method.as_str() {
                        "getManagedBotToken" => json!(format!(
                            "{}:{}",
                            v["user_id"],
                            hex::encode(random::<16>().unwrap())
                        )),
                        "getMe" => {
                            let id = token_id(&token[3..]).unwrap();
                            json!({"id":id,"is_bot":true,"username":names.lock().unwrap()[&id]})
                        }
                        "getManagedBotAccessSettings" => json!({"is_access_restricted":true}),
                        "sendMessage" | "editMessageText" => {
                            if method == "sendMessage" && reject.swap(false, Ordering::Relaxed) {
                                return Json(json!({"ok":false,"error_code":503}));
                            }
                            send.send(v).await.unwrap();
                            json!(true)
                        }
                        "answerCallbackQuery"
                        | "setMyCommands"
                        | "setWebhook"
                        | "setManagedBotAccessSettings"
                        | "deleteWebhook" => json!(true),
                        _ => panic!("unexpected method"),
                    };
                    Json(json!({"ok":true,"result":result}))
                }
            },
        ),
    );
    tokio::spawn(async move { axum::serve(listener, mock).await.unwrap() });
    let config = Extension(Some(bot.clone()));
    let mut hello_headers = HeaderMap::new();
    hello_headers.insert("x-telegram-bot-api-secret-token",bot.hook("manager").parse().unwrap());
    let _ = webhook(State(pool.clone()),config.clone(),Path("manager".into()),hello_headers,
        Json(json!({"update_id":999,"message":{"from":{"id":77,"is_bot":false},"chat":{"type":"private","id":77},"text":"/start"}}))).await.unwrap();
    let hello=receive.try_recv().unwrap();
    assert_eq!(hello["chat_id"],77);
    assert_eq!(hello["reply_markup"]["inline_keyboard"][0][0]["url"],format!("{}/#agent/connections",bot.origin));
    let mut accounts = Vec::new();
    for actor in [7_i64, 8] {
        let session = hex::encode(random::<16>().unwrap());
        let owner=sqlx::query_scalar::<_,String>("INSERT INTO people(alias,session_hash) VALUES('fixture',sha256(convert_to($1,'UTF8'))) RETURNING id::text")
 .bind(&session).fetch_one(&pool).await.unwrap();
        sqlx::query("INSERT INTO account_sessions(owner_id,session_hash,device,expires) VALUES($1::uuid,sha256(convert_to($2,'UTF8')),'fixture',now()+interval '1 hour')")
 .bind(&owner).bind(&session).execute(&pool).await.unwrap();
        let mut h = HeaderMap::new();
        h.insert("origin", origin().parse().unwrap());
        h.insert("cookie", format!("b4r_session={session}").parse().unwrap());
        let connect = change(
            State(pool.clone()),
            config.clone(),
            Path("connect".into()),
            h.clone(),
            Json(json!({"kind":"managed","mode":"live"})),
        )
        .await
        .unwrap();
        let challenge = connect["url"]
            .as_str()
            .unwrap()
            .split("start=")
            .nth(1)
            .unwrap();
        let mut wh = HeaderMap::new();
        wh.insert(
            "x-telegram-bot-api-secret-token",
            bot.hook("manager").parse().unwrap(),
        );
        let mut start = json!({"update_id":actor,"message":{"from":{"id":actor,"is_bot":false},"chat":{"type":"private","id":actor},"text":format!("/start {challenge}")}});
        for _ in 0..2 {
            let _ = webhook(
                State(pool.clone()),
                config.clone(),
                Path("manager".into()),
                wh.clone(),
                Json(start.clone()),
            )
            .await
            .unwrap();
        }
        let first = receive.try_recv().unwrap();
        assert!(receive.try_recv().is_err());
        let code = first["text"]
            .as_str()
            .unwrap()
            .split_whitespace()
            .nth(2)
            .unwrap();
        let confirmation = change(
            State(pool.clone()),
            config.clone(),
            Path("confirm".into()),
            h.clone(),
            Json(json!({"code":code})),
        )
        .await
        .unwrap();
        let name = confirmation["url"]
            .as_str()
            .unwrap()
            .split('?')
            .next()
            .unwrap()
            .rsplit('/')
            .next()
            .unwrap();
        let bot_id = actor + 100;
        names.lock().unwrap().insert(bot_id, name.into());
        let event = json!({"update_id":bot_id,"managed_bot":{"user":{"id":actor,"is_bot":false},"bot":{"id":bot_id,"is_bot":true,"username":name}}});
        let _ = webhook(
            State(pool.clone()),
            config.clone(),
            Path("manager".into()),
            wh.clone(),
            Json(event),
        )
        .await
        .unwrap();
        let link=sqlx::query_scalar::<_,String>("SELECT id::text FROM telegram_links WHERE owner_id=$1::uuid AND NOT active AND credential IS NOT NULL").bind(&owner).fetch_one(&pool).await.unwrap();
        wh.insert(
            "x-telegram-bot-api-secret-token",
            bot.hook(&link).parse().unwrap(),
        );
        start["message"]["text"] = json!("/start welcome");
        let _ = webhook(
            State(pool.clone()),
            config.clone(),
            Path(link.clone()),
            wh.clone(),
            Json(start.clone()),
        )
        .await
        .unwrap();
        assert_eq!(receive.try_recv().unwrap()["chat_id"], actor);
        for (offset, command) in ["/status", "/activity", "/privacy", "/help", "/research", "/teams", "/messages", "/referrals"].iter().enumerate() {
            start["update_id"] = json!(1000000 + offset);
            start["message"]["text"] = json!(command);
            let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()),
                wh.clone(), Json(start.clone())).await.unwrap();
            let reply = receive.try_recv().unwrap();
            assert_eq!(reply["chat_id"], actor);
            assert!(reply["reply_markup"]["inline_keyboard"][0][0]["url"]
                .as_str().unwrap().starts_with(&format!("{}/#", bot.origin)));
        }
        start["update_id"] = json!(1000010);
        start["message"]["text"] = json!("/stop");
        let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()),
            wh.clone(), Json(start.clone())).await.unwrap();
        assert_eq!(receive.try_recv().unwrap()["chat_id"], actor);
        let state = status(State(pool.clone()), config.clone(), h.clone()).await.unwrap();
        assert_eq!(state["mode"], "silent");
        let mut preview = start.clone();
        preview["update_id"] = json!(1000009);
        preview["message"]["text"] = json!("/testalert");
        for _ in 0..2 {
            let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()),
                wh.clone(), Json(preview.clone())).await.unwrap();
        }
        let notice = receive.try_recv().unwrap();
        assert_eq!(notice["chat_id"], actor);
        assert!(notice["text"].as_str().unwrap().contains("test alert"));
        assert_eq!(notice["reply_markup"]["inline_keyboard"].as_array().unwrap().len(), 1);
        assert!(receive.try_recv().is_err());
        let after = status(State(pool.clone()), config.clone(), h.clone()).await.unwrap();
        assert_eq!(after["mode"], "silent");
        assert_eq!(state["active"], true);
        assert_eq!(state["team_updates_available"], true);
        sqlx::query("UPDATE telegram_links SET active=false,failure='Bot access revoked' WHERE id::text=$1")
            .bind(&link).execute(&pool).await.unwrap();
        for (update_id, command) in [(1000011, "/stop"), (1000012, "/start welcome")] {
            start["update_id"] = json!(update_id);
            start["message"]["text"] = json!(command);
            let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()),
                wh.clone(), Json(start.clone())).await.unwrap();
            assert!(receive.try_recv().is_err());
            let state = status(State(pool.clone()), config.clone(), h.clone()).await.unwrap();
            assert_eq!(state["active"], false);
            assert_eq!(state["error"], "Bot access revoked");
        }
        sqlx::query("UPDATE telegram_links SET active=true,failure=NULL,mode='live' WHERE id::text=$1")
            .bind(&link).execute(&pool).await.unwrap();
        accounts.push((owner, h));
    }
    let project=sqlx::query_scalar::<_,String>("INSERT INTO projects(owner_id,name,brief,first_task,skill,minutes,done) VALUES($1::uuid,'test','test','test','test',30,'test') RETURNING id::text")
 .bind(&accounts[0].0).fetch_one(&pool).await.unwrap();
    sqlx::query("INSERT INTO requests(project_id,applicant,note) VALUES($1::uuid,$2::uuid,'secret payload')").bind(&project).bind(&accounts[1].0).execute(&pool).await.unwrap();
    let mut chats = vec![];
    for (_, headers) in &accounts {
        dispatch(&pool, &bot).await.unwrap();
        let notice = receive.try_recv().unwrap();
        assert_eq!(notice["reply_markup"]["inline_keyboard"][0][0]["url"],
            format!("{}/#workspace/projects/{project}", bot.origin));
        chats.push(notice["chat_id"].as_i64().unwrap());
        assert!(!notice.to_string().contains("secret payload"));
        let actor = notice["chat_id"].as_i64().unwrap();
        let link = sqlx::query_scalar::<_, String>("SELECT id::text FROM telegram_links WHERE actor=$1")
            .bind(actor).fetch_one(&pool).await.unwrap();
        let mut callback_headers = HeaderMap::new();
        callback_headers.insert("x-telegram-bot-api-secret-token", bot.hook(&link).parse().unwrap());
        let _ = webhook(State(pool.clone()), config.clone(), Path(link), callback_headers,
            Json(json!({"update_id": 1000020, "callback_query": {
                "id": "read", "from": {"id": actor, "is_bot": false},
                "message": {"chat": {"type": "private", "id": actor}, "message_id": 10},
                "data": notice["reply_markup"]["inline_keyboard"][1][0]["callback_data"]
            }}))).await.unwrap();
        let edited = receive.try_recv().unwrap();
        assert_eq!(edited["chat_id"], actor);
        assert_eq!(edited["reply_markup"]["inline_keyboard"][0][0]["url"],
            notice["reply_markup"]["inline_keyboard"][0][0]["url"]);
        assert_eq!(edited["reply_markup"]["inline_keyboard"].as_array().unwrap().len(), 1);
        let page = events(
            State(pool.clone()),
            headers.clone(),
            Query(Cursor { after: 0 }),
        )
        .await
        .unwrap();
        assert_eq!(page["events"].as_array().unwrap().len(), 1);
    }
    chats.sort();
    assert_eq!(chats, [7, 8]);
    let request = sqlx::query_scalar::<_, String>("UPDATE requests SET state='accepted' WHERE project_id::text=$1 RETURNING id::text")
        .bind(&project).fetch_one(&pool).await.unwrap();
    for _ in 0..2 {
        dispatch(&pool, &bot).await.unwrap();
        let _ = receive.try_recv().unwrap();
    }
    sqlx::query("INSERT INTO updates(project_id,author_id,note) VALUES($1::uuid,$2::uuid,'private member update')")
        .bind(&project).bind(&accounts[1].0).execute(&pool).await.unwrap();
    dispatch(&pool, &bot).await.unwrap();
    let notice = receive.try_recv().unwrap();
    assert_eq!(notice["chat_id"], 7);
    assert_eq!(notice["text"], "New private team update.");
    assert_eq!(notice["reply_markup"]["inline_keyboard"][0][0]["url"],
        format!("{}/#messages/team/{request}", bot.origin));
    dispatch(&pool, &bot).await.unwrap();
    assert!(receive.try_recv().is_err());
    sqlx::query("INSERT INTO updates(project_id,author_id,note) VALUES($1::uuid,$2::uuid,'retry test')")
        .bind(&project).bind(&accounts[1].0).execute(&pool).await.unwrap();
    let link = sqlx::query_scalar::<_, String>("SELECT id::text FROM telegram_links WHERE actor=7")
        .fetch_one(&pool).await.unwrap();
    let event = sqlx::query_scalar::<_, String>("SELECT event_id::text FROM agent_events WHERE connection=$1::uuid ORDER BY sequence DESC LIMIT 1")
        .bind(&link).fetch_one(&pool).await.unwrap();
    reject_next_delivery.store(true, Ordering::Relaxed);
    dispatch(&pool, &bot).await.unwrap();
    let state = sqlx::query_as::<_, (String, i32, bool)>("SELECT delivery,attempts,due>now() FROM agent_events WHERE event_id::text=$1")
        .bind(&event).fetch_one(&pool).await.unwrap();
    assert_eq!(state, ("queued".to_string(), 1, true));
    dispatch(&pool, &bot).await.unwrap();
    assert!(receive.try_recv().is_err());
    sqlx::query("UPDATE agent_events SET due=now() WHERE event_id::text=$1")
        .bind(&event).execute(&pool).await.unwrap();
    let (first, second) = tokio::join!(dispatch(&pool, &bot), dispatch(&pool, &bot));
    first.unwrap();
    second.unwrap();
    assert_eq!(receive.try_recv().unwrap()["chat_id"], 7);
    assert!(receive.try_recv().is_err());
    let state = sqlx::query_as::<_, (String, i32)>("SELECT delivery,attempts FROM agent_events WHERE event_id::text=$1")
        .bind(&event).fetch_one(&pool).await.unwrap();
    assert_eq!(state, ("delivered".to_string(), 2));
    for actor in [7, 8] {
        let link = sqlx::query_scalar::<_, String>("SELECT id::text FROM telegram_links WHERE actor=$1")
            .bind(actor as i64).fetch_one(&pool).await.unwrap();
        let mut headers = HeaderMap::new();
        headers.insert("x-telegram-bot-api-secret-token", bot.hook(&link).parse().unwrap());
        let _ = webhook(State(pool.clone()), config.clone(), Path(link), headers,
            Json(json!({"update_id": 1000021, "message": {
                "from": {"id": actor, "is_bot": false}, "chat": {"type": "private", "id": actor},
                "text": "/messages"
            }}))).await.unwrap();
        let listing = receive.try_recv().unwrap();
        assert_eq!(listing["chat_id"], actor);
        assert_eq!(listing["reply_markup"]["inline_keyboard"][0][0]["url"],
            format!("{}/#messages/team/{request}", bot.origin));
        assert_eq!(listing["reply_markup"]["inline_keyboard"].as_array().unwrap().len(), 2);
        assert!(!listing.to_string().contains("private member update"));
    }
    sqlx::query("INSERT INTO updates(project_id,author_id,note) VALUES($1::uuid,$2::uuid,'queued before mute')")
        .bind(&project).bind(&accounts[1].0).execute(&pool).await.unwrap();
    let link = sqlx::query_scalar::<_, String>("SELECT id::text FROM telegram_links WHERE actor=7")
        .fetch_one(&pool).await.unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("x-telegram-bot-api-secret-token", bot.hook(&link).parse().unwrap());
    let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()), headers,
        Json(json!({"update_id": 1000030, "message": {
            "from": {"id": 7, "is_bot": false}, "chat": {"type": "private", "id": 7}, "text": "/stop"
        }}))).await.unwrap();
    assert_eq!(receive.try_recv().unwrap()["text"], "Notifications muted.");
    let delivery = sqlx::query_scalar::<_, String>("SELECT delivery FROM agent_events WHERE connection=$1::uuid ORDER BY sequence DESC LIMIT 1")
        .bind(&link).fetch_one(&pool).await.unwrap();
    assert_eq!(delivery, "off");
    sqlx::query("UPDATE telegram_links SET mode='live' WHERE id=$1::uuid")
        .bind(&link).execute(&pool).await.unwrap();
    dispatch(&pool, &bot).await.unwrap();
    assert!(receive.try_recv().is_err());
    sqlx::query("INSERT INTO referral_blocks(owner_id,peer,job) VALUES($1::uuid,$2::uuid,'test')")
        .bind(&accounts[0].0).bind(&accounts[1].0).execute(&pool).await.unwrap();
    let link = sqlx::query_scalar::<_, String>("SELECT id::text FROM telegram_links WHERE actor=7")
        .fetch_one(&pool).await.unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("x-telegram-bot-api-secret-token", bot.hook(&link).parse().unwrap());
    let _ = webhook(State(pool.clone()), config.clone(), Path(link.clone()), headers.clone(),
        Json(json!({"update_id": 1000022, "message": {
            "from": {"id": 7, "is_bot": false}, "chat": {"type": "private", "id": 7},
            "text": "/messages"
        }}))).await.unwrap();
    let listing = receive.try_recv().unwrap();
    assert_eq!(listing["reply_markup"]["inline_keyboard"].as_array().unwrap().len(), 1);
    assert!(!listing.to_string().contains(&request));
    let callback_data = &notice["reply_markup"]["inline_keyboard"][1][0]["callback_data"];
    let _ = webhook(State(pool.clone()), config.clone(), Path(link), headers,
        Json(json!({"update_id": 1000023, "callback_query": {
            "id": "blocked-receipt", "from": {"id": 7, "is_bot": false},
            "message": {"chat": {"type": "private", "id": 7}, "message_id": 11},
            "data": callback_data
        }}))).await.unwrap();
    assert!(receive.try_recv().is_err());
    let acknowledged = sqlx::query_scalar::<_, bool>("SELECT acknowledged IS NOT NULL FROM agent_events WHERE event_id::text=$1")
        .bind(callback_data.as_str().unwrap().strip_prefix("seen:").unwrap())
        .fetch_one(&pool).await.unwrap();
    assert!(!acknowledged);
    sqlx::query("UPDATE telegram_links SET kind='shared',username='ManagerBot',bot=NULL,credential=NULL WHERE actor=7")
        .execute(&pool).await.unwrap();
    let switch = |path:&str| change(State(pool.clone()),config.clone(),Path(path.to_owned()),
        accounts[0].1.clone(),Json(json!({})));
    let _ = switch("upgrade").await.unwrap();
    let _ = switch("cancel-upgrade").await.unwrap();
    let state = status(State(pool.clone()),config.clone(),accounts[0].1.clone()).await.unwrap();
    assert!(state["upgrade_url"].is_null() && state["active"]==true);
    let res = switch("upgrade").await.unwrap();
    let name=res["url"].as_str().unwrap().split('?').next().unwrap().rsplit('/').next().unwrap();
    names.lock().unwrap().insert(777,name.into());
    let mut wh=HeaderMap::new();
    wh.insert("x-telegram-bot-api-secret-token",bot.hook("manager").parse().unwrap());
    for (uid,username) in [(299,"UnrelatedBot"),(300,name)] {
        let _=webhook(State(pool.clone()),config.clone(),Path("manager".into()),wh.clone(),
            Json(json!({"update_id":uid,"managed_bot":{"user":{"id":7,"is_bot":false},"bot":{"id":777,"is_bot":true,"username":username}}}))).await.unwrap();
        let state=status(State(pool.clone()),config.clone(),accounts[0].1.clone()).await.unwrap();
        if uid==299 {assert!(state["kind"]=="shared" && state["active"]==true);}
        else {assert!(state["kind"]=="managed" && state["active"]==false && state["mode"]=="live");}
    }
    for (_, headers) in &accounts {
        let _ = change(
            State(pool.clone()),
            config.clone(),
            Path("disconnect".into()),
            headers.clone(),
            Json(json!({})),
        )
        .await
        .unwrap();
    }
    bot.manages_bots.store(false, Ordering::Relaxed);
    let connect = |kind: &str| change(
        State(pool.clone()), config.clone(), Path("connect".into()), accounts[0].1.clone(),
        Json(json!({"kind":kind,"mode":"approval"})),
    );
    assert!(connect("managed").await.is_err());
    let shared = connect("shared").await.unwrap();
    assert!(shared["url"].as_str().unwrap().starts_with("https://t.me/ManagerBot?start="));
}
