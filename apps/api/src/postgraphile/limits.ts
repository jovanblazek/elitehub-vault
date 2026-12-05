/** Largest accepted request body, in bytes. */
export const MAX_REQUEST_BYTES = 16_384

/** Largest accepted GraphQL document, in lexer tokens. */
export const MAX_DOCUMENT_TOKENS = 1000

/**
 * Longest time one GraphQL request may run, in ms.
 * Grafast uses it between steps. PostgreSQL uses it as `statement_timeout`.
 */
export const EXECUTION_TIMEOUT_MS = 10_000
