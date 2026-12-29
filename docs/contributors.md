# Contributors

This is the quick onboarding guide for contributors. It is intentionally high level.

For deeper internals:

- Architecture and data flow: [docs/architecture.md](architecture.md)
- Database migration details: [docs/database-migrations.md](database-migrations.md)
- SSE API behavior and payloads: [docs/sse.md](sse.md)
- Repository engineering conventions: [AGENTS.md](../AGENTS.md)

This repository uses a Turborepo monorepo with applications under `apps/*` and shared libraries under `packages/*`.

## Prerequisites

- **Node.js** 26.15.1 or a later 26.x version
- **pnpm** 12.x
- **Docker** and Docker Compose (for local database)

## Quick Start

1. **Clone the repository:**

   ```bash
   git clone https://github.com/jovanblazek/elitehub-vault.git
   cd elitehub-vault
   ```

2. **Install dependencies:**

   ```bash
   pnpm install
   ```

3. **Set up environment:**

   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start database services:**

   ```bash
   pnpm docker:up
   ```

5. **Run database migrations:**

   ```bash
   pnpm drizzle:migrate
   ```

6. **Start development pipeline:**

   ```bash
   pnpm dev
   ```

The GraphQL API is available at `http://localhost:3000/graphql` unless `PORT` is changed in `.env`.

## Development Commands

```bash
pnpm dev                 # Run all workspace dev tasks through Turbo
pnpm dev:api             # Run apps/api and its local dependencies
pnpm dev:eddn-listener   # Run apps/eddn-listener and its local dependencies
pnpm dev:eddn-worker     # Run apps/eddn-worker and its local dependencies
pnpm typecheck           # Type check the code
pnpm test                # Run unit tests
pnpm test:db             # Run database tests (needs the db-test container)
pnpm build               # Build all apps and packages
pnpm format              # Format all code with Prettier
pnpm lint                # Lint code with Oxlint
pnpm depcruise           # Check module boundaries and import cycles
pnpm knip                # Report unused files, exports and dependencies
pnpm drizzle:generate    # Delegate to packages/db and generate migrations
pnpm drizzle:check       # Fail if the schema changed without a migration
pnpm drizzle:migrate     # Delegate to packages/db and run migrations
pnpm drizzle:studio      # Delegate to packages/db and open Drizzle Studio

# Docker
pnpm docker:up           # Start PostgreSQL, the test database and Redis
pnpm docker:down         # Stop services
```

## Testing

Automated tests run through `pnpm test` (Turbo) and live next to the code they cover, in `src/**/*.test.ts`. Turbo builds the workspace packages they depend on first, so use the `pnpm turbo` commands below. `pnpm --filter <name> test` skips that build.

Use targeted runs when possible:

- API route, auth, SSE, or GraphQL behavior changed:
  `pnpm turbo test --filter=@elitehub/api`
- EDDN ingestion changed:
  `pnpm turbo test --filter=@elitehub/eddn-listener` or `pnpm turbo test --filter=@elitehub/eddn-worker`
- Realtime contracts, event payloads, or queue schemas changed:
  `pnpm turbo test --filter=@elitehub/queue-contracts`
- Worker processing or PostgreSQL triggers behind realtime events changed:
  `docker compose up -d db-test`, then `pnpm test:db`
- Custom lint rules changed:
  `pnpm turbo test --filter=@elitehub/lint-rules`
- Cross-workspace or risky changes:
  `pnpm test`

Database tests (`*.db.test.ts`) run the worker code against a real PostgreSQL, because much of the realtime event logic is in triggers. Each run drops and migrates the throwaway `db-test` database. It never touches the one from `.env`.

## Contributing Guidelines

1. **Fork the repository** and create a feature branch
2. **Follow code style** guidelines in this document
3. **Write clear commit messages**
4. **Run verification** before submitting:
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm depcruise`
   - `pnpm knip`
   - `pnpm drizzle:check`
   - `pnpm format`
   - relevant tests from the testing section
5. **Submit a pull request** with a clear description of changes, or cause of a bug.

## Environment Variables

See `.env.example` for all available configuration options. Key variables:

- `PORT` - HTTP server port (default: 3000)
- `LOG_LEVEL` - Logging level (`debug`, `info`, `warn`, `error`)
- `SENTRY_DSN_API` - API Sentry DSN (optional)
- `SENTRY_DSN_EDDN_WORKER` - EDDN worker Sentry DSN (optional)
- `SENTRY_DSN_EDDN_LISTENER` - EDDN listener Sentry DSN (optional)

## Code Style

Oxlint enforces most of this, including rules against comments that repeat the code. The custom rules live in `packages/lint-rules`. Lint disable comments are not allowed. If no fix is possible, propose an exception for that file and rule in the `overrides` of `.oxlintrc.json`, with a comment that gives the reason.

- Use ES modules and keep `.js` extensions in imports, even in `.ts` files. Only `packages/lint-rules` uses `.ts`, because it runs without a build.
- Prefer named imports when practical.
- Prefix logs with a component label such as `[API]` or `[EDDN Worker]`.
- Use Drizzle for database access.
- Use `db.transaction()` for multi-step database writes.
- Keep app runtime instances process-local; do not share live Redis, BullMQ, or DB clients across apps.
