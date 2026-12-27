use std::{pin::pin, time::Duration};

use bullmq::{
    Queue,
    options::{JobOptions, QueueOptions, RedisConnectionOptions},
};
use serde_json::Value;
use tokio::time::{sleep, timeout};

use crate::{
    Error,
    contract::{DEFAULT_JOB_OPTIONS_JSON, QUEUE_NAME},
    env, telemetry,
};

const RETRY_DELAY: Duration = Duration::from_millis(500);
const REPORT_AFTER: Duration = Duration::from_secs(10);

pub async fn connect() -> Result<Queue, Error> {
    let mut redis = RedisConnectionOptions::new()
        .host(env::required("REDIS_HOST")?)
        .port(env::required("REDIS_PORT")?.parse()?);
    if let Some(username) = env::optional("REDIS_USERNAME") {
        redis = redis.username(username);
    }
    if let Some(password) = env::optional("REDIS_PASSWORD") {
        redis = redis.password(password);
    }
    let options = QueueOptions::new()
        .connection(redis)
        .default_job_options(default_job_options()?);
    Ok(Queue::with_options(QUEUE_NAME, options).await?)
}

fn default_job_options() -> Result<JobOptions, serde_json::Error> {
    serde_json::from_str(DEFAULT_JOB_OPTIONS_JSON)
}

/// While this retries, new messages wait in the receiver's buffer.
pub async fn enqueue(queue: &Queue, job_name: &str, payload: &Value) {
    let mut adding = pin!(add_with_retries(queue, job_name, payload));

    // The Redis client can wait for a reconnect without returning an error, so watch the time instead.
    // The timeout only borrows the add: cancelling it and starting again could enqueue the job twice.
    if timeout(REPORT_AFTER, &mut adding).await.is_err() {
        telemetry::capture_error("enqueue", &"Redis does not accept jobs, still retrying");
        adding.await;
    }
}

async fn add_with_retries(queue: &Queue, job_name: &str, payload: &Value) {
    while let Err(error) = queue.add(job_name, payload).await {
        tracing::warn!(%error, job_name, "[EDDN Listener] Adding a job failed, retrying");
        sleep(RETRY_DELAY).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn understands_every_default_job_option() {
        let expected: Value = serde_json::from_str(DEFAULT_JOB_OPTIONS_JSON).unwrap();

        // serde skips unknown options, so one that this crate does not support would go missing here.
        let actual = serde_json::to_value(default_job_options().unwrap()).unwrap();

        assert_eq!(actual, expected);
    }
}
