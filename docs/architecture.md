# Architecture

This document summarizes the runtime architecture at a high level.

## Monorepo Components

- `apps/api` - Koa API, PostGraphile integration, auth, SSE, and realtime relay
- `apps/eddn-listener` - subscribes to EDDN (ZeroMQ) and enqueues jobs to BullMQ
- `apps/eddn-listener-rs` - Rust replacement for `apps/eddn-listener` that uses far less memory. Run only one of the two, because each enqueues every message
- `apps/eddn-worker` - consumes queue jobs and writes state into PostgreSQL
- `packages/db` - shared Drizzle schema and migrations
- `packages/eddn-contracts` - shared EDDN message types and filters
- `packages/lint-rules` - custom Oxlint rules
- `packages/queue-contracts` - shared queue and realtime payload contracts
- `packages/runtime-config` - shared env/logging/Redis/Sentry helpers

## Data Pipeline

```mermaid
flowchart TD
    A[EDDN Feed ZeroMQ]
    B[apps/eddn-listener]
    C[Redis BullMQ Queue]
    D[apps/eddn-worker]
    E[PostgreSQL + eventOutbox]
    F[apps/api relay + SSE]
    G[GraphQL API Koa]

    A --> B --> C --> D --> E --> F
    E --> G
```

## Listener Contract

TypeScript owns the contract between the Rust listener and the worker. These checks replace the compiler errors that a TypeScript listener would give:

| Change                                                                                  | What fails                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| A field that the listener reads is renamed or changes type in `packages/eddn-contracts` | `pnpm typecheck`, in `contract/renderContract.ts` |
| A type, filter rule, queue name or job option changes, but `src/contract.rs` is old     | `pnpm test`                                       |
| The new `src/contract.rs` does not fit the Rust code                                    | `cargo clippy`                                    |
| A new default job option is not supported by the Rust BullMQ crate                      | `cargo test`                                      |
| A new queue option is not in the generated contract                                     | `pnpm test`                                       |
| The two filters disagree on a case in `fixtures/filter.json`                            | `pnpm test` or `cargo test`                       |
| The Rust and Node BullMQ versions stop understanding each other                         | `test:e2e`                                        |

A new filter rule is not caught until `fixtures/filter.json` has a case for it, so add one with each rule.

The listener reads only the fields it filters on and forwards the rest of the payload unchanged. A change to any other field of the message types therefore needs no Rust change. EDDN itself can still send data that does not match the types, and only the worker's validation catches that.

## Faction State History

- When the worker changes a row in `factionStates`, it also writes a row in `factionStateHistory`. Both writes occur in one transaction.
- The worker ignores stale messages and old data sent after the tick.
- Each hour, a job on the `maintenance` queue deletes history rows that are older than 30 days. For each faction and system, the job keeps the newest old row.

## Realtime SSE Pipeline

1. PostgreSQL triggers write realtime candidates into `eventOutbox` when the worker changes state tables.
2. API relay reads outbox rows and publishes to Redis channels.
3. SSE connections subscribe by event type and routing key.
4. Broker fans out matching events to connected clients.

## Realtime Event Scope

- Endpoint: `GET /realtime/sse`
- Auth: API key required (`X-API-Key`)
- Supported event types:
  - `systemPowerplayUpdated`
  - `factionPresenceChanged`
  - `factionStateChanged`
  - `factionControlThreatChanged`
- Routing keys:
  - `powerId` for `systemPowerplayUpdated`
  - `factionId` for faction events
- Optional narrowing: `systemId` filters

For payload-level details, examples, and semantics, see [docs/sse.md](sse.md).
