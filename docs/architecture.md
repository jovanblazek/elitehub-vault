# Architecture

This document summarizes the runtime architecture at a high level.

## Monorepo Components

- `apps/api` - Koa API, PostGraphile integration, auth, SSE, and realtime relay
- `apps/eddn-listener` - subscribes to EDDN (ZeroMQ) and enqueues jobs to BullMQ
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

## Faction State History

- When the worker changes a row in `factionStates`, it also writes a row in `factionStateHistory`. Both writes occur in one transaction.
- The worker ignores stale messages and old data sent after the tick.
- Each hour, a job on the `maintenance` queue deletes history rows that are older than 30 days. For each faction and system, the job keeps the newest old row.

## Galaxy Tick Detection

- Every 2 minutes, a job on the `maintenance` queue looks for a new tick in `factionStateHistory`: a burst of state changes in several systems.
- The job writes each new tick as a row in `galaxyTicks`.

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
  - `galaxyTickDetected`
- Routing keys:
  - `powerId` for `systemPowerplayUpdated`
  - `factionId` for faction events
  - none for `galaxyTickDetected`
- Optional narrowing: `systemId` filters

For payload-level details, examples, and semantics, see [docs/sse.md](sse.md).
