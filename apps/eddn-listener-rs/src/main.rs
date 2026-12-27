// The generator does not format its output like rustfmt.
#[rustfmt::skip]
mod contract;
mod env;
mod filter;
mod monitors;
mod queue;
mod receiver;
mod telemetry;

use std::process::ExitCode;

use bullmq::Queue;
use chrono::Utc;
use monitors::EnqueueTracker;
use tokio::{
    signal::unix::{SignalKind, signal},
    sync::mpsc,
};

type Error = Box<dyn std::error::Error + Send + Sync>;

// One thread is enough for a few messages per second and keeps memory low.
#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    // Production sets real environment variables and has no .env file.
    dotenvy::dotenv().ok();
    let _sentry = telemetry::init();

    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            telemetry::capture_fatal(&error);
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), Error> {
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    let url = env::optional("EDDN_URL").unwrap_or_else(|| contract::EDDN_URL.into());
    let frames = receiver::subscribe(&url)?;
    tracing::info!(url, "[EDDN Listener] Subscribed to EDDN");

    tokio::select! {
        result = listen(frames) => result?,
        _ = terminate.recv() => {}
        _ = interrupt.recv() => {}
    }
    tracing::info!("[EDDN Listener] Shutting down");
    Ok(())
}

async fn listen(frames: mpsc::Receiver<Vec<u8>>) -> Result<(), Error> {
    let queue = queue::connect().await?;
    let tracker = EnqueueTracker::new();

    tokio::select! {
        result = process(frames, &queue, &tracker) => result,
        () = monitors::watch_queue(&queue) => Ok(()),
        () = monitors::watch_enqueues(&tracker) => Ok(()),
    }
}

async fn process(
    mut frames: mpsc::Receiver<Vec<u8>>,
    queue: &Queue,
    tracker: &EnqueueTracker,
) -> Result<(), Error> {
    while let Some(frame) = frames.recv().await {
        match parse(&frame) {
            Ok(Some((job_name, payload))) => {
                queue::enqueue(queue, &job_name, &payload).await;
                tracker.mark_success();
            }
            Ok(None) => {}
            Err(error) => telemetry::capture_error("message_processing", &error),
        }
    }
    Err("The EDDN receiver stopped".into())
}

fn parse(frame: &[u8]) -> Result<Option<(String, serde_json::Value)>, Error> {
    let payload = receiver::decode(frame)?;
    let job_name = filter::job_name(&payload, Utc::now().timestamp_millis())?;
    Ok(job_name.map(|name| (name, payload)))
}
