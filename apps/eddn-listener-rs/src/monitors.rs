use std::{
    cell::Cell,
    time::{Duration, Instant},
};

use bullmq::Queue;
use chrono::Utc;
use sentry::Level;
use tokio::time::interval;

use crate::{Error, env, telemetry};

const QUEUE_INTERVAL: Duration = Duration::from_secs(60);
/// High enough to stay quiet during deployments, when the worker is offline for a few minutes.
const WAITING_JOBS_THRESHOLD: u64 = 3_000;
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(30);
const STATUS_INTERVAL: Duration = Duration::from_secs(60);
const ENQUEUE_GAP_THRESHOLD: Duration = Duration::from_secs(120);
const UPTIME_KUMA_TIMEOUT: Duration = Duration::from_secs(10);

struct Alert {
    alert_type: &'static str,
    problem: &'static str,
    recovery: &'static str,
    is_open: bool,
}

impl Alert {
    fn update(&mut self, has_problem: bool, details: &[(&str, u64)]) {
        if self.is_open == has_problem {
            return;
        }
        self.is_open = has_problem;
        if has_problem {
            telemetry::capture_alert(Level::Warning, self.alert_type, self.problem, details);
        } else {
            let alert_type = format!("{}_recovered", self.alert_type);
            telemetry::capture_alert(Level::Info, &alert_type, self.recovery, details);
        }
    }
}

pub struct EnqueueTracker {
    started_at: Instant,
    last_success_at: Cell<Option<Instant>>,
}

impl EnqueueTracker {
    pub fn new() -> Self {
        Self {
            started_at: Instant::now(),
            last_success_at: Cell::new(None),
        }
    }

    pub fn mark_success(&self) {
        self.last_success_at.set(Some(Instant::now()));
    }

    fn gap(&self) -> Duration {
        self.last_success_at
            .get()
            .unwrap_or(self.started_at)
            .elapsed()
    }
}

pub async fn watch_queue(queue: &Queue) {
    let mut ticks = interval(QUEUE_INTERVAL);
    let mut backlog = Alert {
        alert_type: "queue_backlog",
        problem: "EDDN queue backlog threshold exceeded",
        recovery: "EDDN queue backlog recovered",
        is_open: false,
    };
    loop {
        ticks.tick().await;
        if let Err(error) = check_queue(queue, &mut backlog).await {
            telemetry::capture_error("queue_monitor", &error);
        }
    }
}

async fn check_queue(queue: &Queue, backlog: &mut Alert) -> Result<(), Error> {
    let counts = queue.get_job_counts().await?;
    let oldest_waiting_job_age_ms = queue
        .get_waiting(0, 0)
        .await?
        .first()
        .map_or(0, |job| elapsed_since(job.timestamp()));
    tracing::info!(
        waiting = counts.waiting,
        active = counts.active,
        delayed = counts.delayed,
        oldest_waiting_job_age_ms,
        "[EDDN Listener] Queue health"
    );
    backlog.update(
        counts.waiting > WAITING_JOBS_THRESHOLD,
        &[
            ("waiting", counts.waiting),
            ("active", counts.active),
            ("delayed", counts.delayed),
            ("oldestWaitingJobAgeMs", oldest_waiting_job_age_ms),
        ],
    );
    Ok(())
}

fn elapsed_since(timestamp_ms: u64) -> u64 {
    u64::try_from(Utc::now().timestamp_millis())
        .unwrap_or_default()
        .saturating_sub(timestamp_ms)
}

pub async fn watch_enqueues(tracker: &EnqueueTracker) {
    let push_url = env::optional("UPTIME_KUMA_PUSH_URL_EDDN_LISTENER");
    let mut ticks = interval(HEARTBEAT_INTERVAL);
    let mut enqueue_gap = Alert {
        alert_type: "enqueue_heartbeat_gap",
        problem: "EDDN listener enqueue heartbeat gap detected",
        recovery: "EDDN listener enqueue heartbeat recovered",
        is_open: false,
    };
    let mut last_status_at = Instant::now();
    let mut last_push_at = Instant::now();
    loop {
        ticks.tick().await;
        let gap = tracker.gap();
        let gap_ms = u64::try_from(gap.as_millis()).unwrap_or(u64::MAX);

        if last_status_at.elapsed() >= STATUS_INTERVAL {
            tracing::info!(time_since_last_job_ms = gap_ms, "[EDDN Listener] Heartbeat");
            last_status_at = Instant::now();
        }

        if let Some(url) = &push_url
            && tracker.last_success_at.get().is_some()
            && gap < ENQUEUE_GAP_THRESHOLD
            && last_push_at.elapsed() >= STATUS_INTERVAL
        {
            match push_to_uptime_kuma(heartbeat_url(url, gap_ms)).await {
                Ok(()) => last_push_at = Instant::now(),
                Err(error) => telemetry::capture_error("uptime_kuma_heartbeat", &error),
            }
        }

        enqueue_gap.update(
            gap >= ENQUEUE_GAP_THRESHOLD,
            &[("timeSinceLastJobQueuedMs", gap_ms)],
        );
    }
}

fn heartbeat_url(url: &str, gap_ms: u64) -> String {
    if url.ends_with("ping=") {
        format!("{url}{gap_ms}")
    } else {
        url.to_owned()
    }
}

async fn push_to_uptime_kuma(url: String) -> Result<(), Error> {
    tokio::task::spawn_blocking(move || {
        ureq::get(&url)
            .config()
            .timeout_global(Some(UPTIME_KUMA_TIMEOUT))
            .build()
            .call()
    })
    .await??;
    Ok(())
}
