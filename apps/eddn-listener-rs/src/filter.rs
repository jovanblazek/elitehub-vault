use chrono::DateTime;
use serde::Deserialize;
use serde_json::Value;

use crate::contract::{
    IGNORE_NEWER_THAN_MS, IGNORE_OLDER_THAN_MS, JOB_NAME_PREFIX, JOURNAL_SCHEMA, JournalMessage,
    MAJOR_GAME_VERSION, SCHEMA_REF_FIELD, SOFTWARE_PREFIXES, SUPPORTED_EVENTS,
};

pub fn job_name(payload: &Value, now_ms: i64) -> Result<Option<String>, serde_json::Error> {
    // Other schemas have other shapes, so check this before reading any field.
    if payload[SCHEMA_REF_FIELD] != JOURNAL_SCHEMA {
        return Ok(None);
    }
    let JournalMessage { header, message } = JournalMessage::deserialize(payload)?;

    let is_supported_game = header
        .gameversion
        .is_some_and(|version| version.starts_with(MAJOR_GAME_VERSION));
    let is_supported_software = SOFTWARE_PREFIXES
        .iter()
        .any(|prefix| header.software_name.starts_with(prefix));
    let is_recent = DateTime::parse_from_rfc3339(&message.timestamp).is_ok_and(|timestamp| {
        (now_ms - IGNORE_OLDER_THAN_MS..=now_ms + IGNORE_NEWER_THAN_MS)
            .contains(&timestamp.timestamp_millis())
    });
    let is_supported = is_supported_game
        && is_supported_software
        && is_recent
        && SUPPORTED_EVENTS.contains(&message.event.as_str())
        && !message.star_system.is_empty();

    if !is_supported {
        return Ok(None);
    }
    Ok(Some(format!(
        "{JOB_NAME_PREFIX}:{}:{}",
        message.event, message.star_system
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Fixtures {
        now: String,
        cases: Vec<Case>,
    }

    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Case {
        name: String,
        job_name: Option<String>,
        message: Value,
    }

    #[test]
    fn matches_the_shared_fixtures() {
        let fixtures: Fixtures =
            serde_json::from_str(include_str!("../fixtures/filter.json")).unwrap();
        let now_ms = DateTime::parse_from_rfc3339(&fixtures.now)
            .unwrap()
            .timestamp_millis();

        assert!(!fixtures.cases.is_empty());
        for case in fixtures.cases {
            let actual = job_name(&case.message, now_ms).unwrap();
            assert_eq!(actual, case.job_name, "{}", case.name);
        }
    }

    #[test]
    fn reports_a_journal_message_without_a_required_field() {
        let payload = serde_json::json!({ SCHEMA_REF_FIELD: JOURNAL_SCHEMA, "message": {} });

        assert!(job_name(&payload, 0).is_err());
    }
}
