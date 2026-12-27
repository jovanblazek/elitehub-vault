use std::fmt::Display;

use sentry::{ClientInitGuard, ClientOptions, Level};
use tracing_subscriber::EnvFilter;

use crate::env;

const COMPONENT: &str = "eddn-listener";

/// Keep the guard alive until shutdown, because dropping it sends the pending events.
pub fn init() -> ClientInitGuard {
    let level = env::optional("LOG_LEVEL").unwrap_or_else(|| "info".into());
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::new(format!("warn,eddn_listener={level}")))
        .with_target(false)
        .init();

    let environment = env::optional("NODE_ENV").unwrap_or_else(|| "development".into());
    let dsn = if environment == "production" {
        env::optional("SENTRY_DSN_EDDN_LISTENER")
    } else {
        None
    };
    let mut options = ClientOptions::default();
    options.dsn = dsn.and_then(|dsn| match dsn.parse() {
        Ok(dsn) => Some(dsn),
        Err(error) => {
            tracing::error!(%error, "[Sentry] SENTRY_DSN_EDDN_LISTENER is not valid");
            None
        }
    });
    options.release = env::optional("SENTRY_RELEASE").map(Into::into);
    options.environment = Some(environment.into());
    options.server_name = Some(COMPONENT.into());
    let guard = sentry::init(options);
    sentry::configure_scope(|scope| {
        scope.set_tag("service", COMPONENT);
        scope.set_tag("component", COMPONENT);
    });
    guard
}

pub fn capture_error(error_type: &str, error: &dyn Display) {
    capture(Level::Error, error_type, error);
}

pub fn capture_fatal(error: &dyn Display) {
    capture(Level::Fatal, "fatal", error);
}

fn capture(level: Level, error_type: &str, error: &dyn Display) {
    tracing::error!(%error, error_type, "[EDDN Listener] Error");
    sentry::with_scope(
        |scope| scope.set_tag("error_type", error_type),
        || sentry::capture_message(&format!("{error_type}: {error}"), level),
    );
}

pub fn capture_alert(level: Level, alert_type: &str, message: &str, details: &[(&str, u64)]) {
    if level == Level::Warning {
        tracing::warn!(alert_type, ?details, "[EDDN Listener] {message}");
    } else {
        tracing::info!(alert_type, ?details, "[EDDN Listener] {message}");
    }
    sentry::with_scope(
        |scope| {
            scope.set_tag("alert_type", alert_type);
            for (name, value) in details {
                scope.set_extra(name, (*value).into());
            }
        },
        || sentry::capture_message(message, level),
    );
}
