use crate::Error;

/// Treats an empty variable as missing, like the TypeScript apps.
pub fn optional(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|value| !value.is_empty())
}

pub fn required(name: &str) -> Result<String, Error> {
    optional(name).ok_or_else(|| format!("Missing environment variable {name}").into())
}
