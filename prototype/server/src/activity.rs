//! One database listener per instance, one coalescing wake-up per member.
//! An SSE message is never proof of permission. All data reads reauthenticate.
use super::*;
use axum::{
    response::sse::{Event, KeepAlive, Sse},
    Extension,
};
use sqlx::postgres::PgListener;
use std::{
    collections::HashMap,
    convert::Infallible,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{sync::watch, time::Instant};

#[derive(Clone, Default)]
pub(super) struct Hub(Arc<Mutex<HashMap<String, watch::Sender<()>>>>);

impl Hub {
    fn subscribe(&self, who: String) -> Result<Subscription, Fail> {
        let mut members = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let sender = members
            .entry(who.clone())
            .or_insert_with(|| watch::channel(()).0);
        if sender.receiver_count() >= 6 {
            return Err(Fail(
                StatusCode::TOO_MANY_REQUESTS,
                "Too many active workspace tabs.",
            ));
        }
        let mut changes = sender.subscribe();
        // Reconcile after connection or reconnection, including changes made
        // between the first workspace fetch and stream establishment.
        changes.mark_changed();
        Ok(Subscription {
            who,
            changes: Some(changes),
            hub: self.clone(),
            deadline: Instant::now() + Duration::from_secs(300),
        })
    }

    fn invalidate(&self, who: Option<&str>) {
        let members = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(key) = who {
            if let Some(member) = members.get(key) {
                member.send_replace(());
            }
        } else {
            for member in members.values() {
                member.send_replace(());
            }
        }
    }
}

struct Subscription {
    who: String,
    changes: Option<watch::Receiver<()>>,
    hub: Hub,
    deadline: Instant,
}

impl Drop for Subscription {
    fn drop(&mut self) {
        let mut members = self.hub.0.lock().unwrap_or_else(|e| e.into_inner());
        self.changes.take();
        if members
            .get(&self.who)
            .is_some_and(|s| s.receiver_count() == 0)
        {
            members.remove(&self.who);
        }
    }
}

pub(super) async fn listen(pool: &PgPool) -> Result<Hub, sqlx::Error> {
    let mut listener = PgListener::connect_with(pool).await?;
    listener.listen("b4r_referrals").await?;
    let hub = Hub::default();
    let updates = hub.clone();
    tokio::spawn(async move {
        loop {
            match listener.try_recv().await {
                Ok(Some(n)) if n.payload() == "catalog" => updates.invalidate(None),
                Ok(Some(n)) => updates.invalidate(Some(n.payload())),
                Ok(None) => updates.invalidate(None),
                Err(_) => {
                    eprintln!("Referral listener unavailable. Retrying.");
                    tokio::time::sleep(Duration::from_secs(3)).await;
                }
            }
        }
    });
    Ok(hub)
}

pub(super) async fn stream(
    State(pool): State<PgPool>,
    Extension(hub): Extension<Hub>,
    h: HeaderMap,
) -> Result<Response, Fail> {
    if h.contains_key("origin") {
        guard(&h)?;
    }
    let who = api::identity(&pool, &h).await?;
    if who.is_empty() {
        return Ok(StatusCode::NO_CONTENT.into_response());
    }
    let subscription = hub.subscribe(who)?;
    let events = futures_util::stream::unfold(subscription, |mut sub| async move {
        tokio::time::timeout_at(sub.deadline, sub.changes.as_mut()?.changed())
            .await
            .ok()?
            .ok()?;
        let event = Event::default().data("sync");
        Some((Ok::<_, Infallible>(event), sub))
    });
    Ok(Sse::new(events)
        .keep_alive(KeepAlive::default())
        .into_response())
}

pub(super) async fn snapshot(
    State(pool): State<PgPool>,
    h: HeaderMap,
) -> Result<Json<Value>, Fail> {
    let who = api::identity(&pool, &h).await?;
    let state = sqlx::query_scalar::<_, Value>(include_str!("referrals.sql"))
        .bind(who)
        .fetch_optional(&pool)
        .await?
        .unwrap_or(Value::Null);
    Ok(Json(state))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn isolate_coalesce_and_release() {
        let hub = Hub::default();
        let mut a = hub.subscribe("first".into()).unwrap();
        let mut b = hub.subscribe("second".into()).unwrap();
        a.changes.as_mut().unwrap().borrow_and_update();
        b.changes.as_mut().unwrap().borrow_and_update();
        hub.invalidate(Some("first"));
        hub.invalidate(Some("first"));
        assert!(a.changes.as_ref().unwrap().has_changed().unwrap());
        assert!(!b.changes.as_ref().unwrap().has_changed().unwrap());
        a.changes.as_mut().unwrap().borrow_and_update();
        assert!(!a.changes.as_ref().unwrap().has_changed().unwrap());
        let tabs: Vec<_> = (0..5)
            .map(|_| hub.subscribe("first".into()).unwrap())
            .collect();
        assert!(hub.subscribe("first".into()).is_err());
        drop(tabs);
        drop(a);
        drop(b);
        assert!(hub.0.lock().unwrap().is_empty());
    }
}
