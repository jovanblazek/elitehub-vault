EliteHub Vault ingests Elite Dangerous events from EDDN into PostgreSQL and serves them through a public GraphQL API and an SSE stream. It is a pnpm and Turborepo monorepo.

# Commands

Run the scripts in the root `package.json` from the workspace root.

- Test one workspace with its root script, such as `pnpm test:api`. Add `-- sseBroker` to run only matching test files. These scripts go through Turbo, which first builds the workspace packages that the tests load from `dist`. pnpm handles its own `--filter` flag without Turbo, so `pnpm --filter <name> test` and `pnpm test --filter=<name>` skip that build.
- A stop hook runs `pnpm typecheck` and `pnpm lint` when you finish. CI also runs the checks below, so run them yourself when they apply:
  - `pnpm depcruise` when imports between modules change. It rejects import cycles, app-to-app imports and package-to-app imports.
  - `pnpm knip` when you add or remove files, exports or dependencies.
  - `pnpm test` for the workspaces whose behavior changed.

# Architecture

EDDN (ZeroMQ) → `apps/eddn-listener` → BullMQ on Redis → `apps/eddn-worker` → PostgreSQL → `apps/api`

- Apps deploy independently. Shared code goes in `packages/*`, but each app creates its own Redis, BullMQ and database clients.
- PostgreSQL triggers write the `eventOutbox` rows behind realtime events. The worker only changes the state tables. `EventOutboxRelay` in `apps/api` then publishes the rows to Redis for the SSE broker.
- The trigger functions exist only in the SQL files in `packages/db/drizzle/`, not in `schema.ts`. Later migrations replace some of them, so search for the newest definition before you change one.

Read these when the task touches their area:

- `docs/architecture.md`: data pipeline, faction state history and its retention
- `docs/sse.md`: SSE parameters, payloads and connection behavior. It is the public contract, so update it with any change to that behavior.
- `docs/database-migrations.md`: migration workflow and recovery of the local migrations table

# Database changes

PostGraphile builds the public GraphQL schema from the `public` database schema, so a new table, column or function is exposed to API consumers by default, and renaming or dropping one breaks them. Hide internal ones in `apps/api/src/postgraphile/plugins/SmartTagsPlugin.ts`.

1. Edit `packages/db/src/schema.ts`.
2. Run `pnpm drizzle:generate`. For triggers, functions or data changes, which Drizzle cannot derive from the schema, run `pnpm drizzle:generate --custom --name <name>` and write the SQL yourself.
3. Review the generated SQL in `packages/db/drizzle/`.
4. Apply it with `pnpm drizzle:migrate`. This uses `POSTGRES_CONNECTION_STRING` from the shell or the root `.env`, and ignores `DOTENV_CONFIG_PATH`.
5. Commit `schema.ts` together with everything generated in `packages/db/drizzle/`.

# Adding a realtime event type

Typecheck does not catch every place that lists the event types. Update all of these:

- `packages/queue-contracts/src/realtime.ts`: event name, payload schemas and channel
- a migration with the trigger that writes the `eventOutbox` row
- `apps/api/src/realtime/eventPublishTargets.ts`
- `apps/api/src/realtime/sse/eventRegistry.ts`
- `apps/api/src/realtime/sse/subscriptionParams.ts`
- `docs/sse.md`, `docs/architecture.md` and the SSE section of `README.md`

# Environment

All apps and packages load the `.env` in the workspace root. Set `DOTENV_CONFIG_PATH` to load a different file.

# Code style

- Use Drizzle for database access, and `db.transaction()` when a change needs more than one write.
- Start log messages with a component label, such as `[SSE]` or `[ApiKeyAuth]`.
- Let names and structure say what the code does, and use comments to explain why. A comment about what the code does is fine only in code that is very hard to read, or in dev tools and one-time scripts.

# Commits and docs

- Use Conventional Commits, such as `feat(api): ...`. semantic-release picks the next version from them on `main`.
- When a command or setup step changes, update `docs/contributors.md` as well.
