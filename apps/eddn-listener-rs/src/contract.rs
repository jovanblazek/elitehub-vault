// Generated from packages/eddn-contracts and packages/queue-contracts. Do not edit.
// Update it with `pnpm --filter @elitehub/eddn-listener-rs contract:generate`.
use serde::Deserialize;

pub const EDDN_URL: &str = "tcp://eddn.edcd.io:9500";
pub const JOURNAL_SCHEMA: &str = "https://eddn.edcd.io/schemas/journal/1";
pub const MAJOR_GAME_VERSION: &str = "4";
pub const SOFTWARE_PREFIXES: &[&str] = &["E:D Market Connector","EDDiscovery","EDO Materials Helper","EDDI","EDDLite"];
pub const SUPPORTED_EVENTS: &[&str] = &["FSDJump","Location","Docked"];
pub const IGNORE_OLDER_THAN_MS: i64 = 600000;
pub const IGNORE_NEWER_THAN_MS: i64 = 300000;

pub const QUEUE_NAME: &str = "eddn";
pub const JOB_NAME_PREFIX: &str = "journal-processing";
pub const DEFAULT_JOB_OPTIONS_JSON: &str = "{\"attempts\":3,\"backoff\":{\"type\":\"exponential\",\"delay\":1000},\"removeOnComplete\":true,\"removeOnFail\":true}";

pub const SCHEMA_REF_FIELD: &str = "$schemaRef";

#[derive(Debug, Deserialize)]
pub struct Header {
    #[serde(rename = "softwareName")]
    pub software_name: String,
    #[serde(rename = "gameversion")]
    pub gameversion: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct Message {
    #[serde(rename = "event")]
    pub event: String,
    #[serde(rename = "StarSystem")]
    pub star_system: String,
    #[serde(rename = "timestamp")]
    pub timestamp: String,
}

#[derive(Debug, Deserialize)]
pub struct JournalMessage {
    pub header: Header,
    pub message: Message,
}
