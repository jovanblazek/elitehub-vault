EliteHub Vault ingests Elite Dangerous events from EDDN into PostgreSQL and serves them through a public GraphQL API and an SSE stream.

EDDN → `apps/eddn-listener` → BullMQ → `apps/eddn-worker` → PostgreSQL → `apps/api`

# Checks

- Test one workspace with `pnpm turbo test --filter=@elitehub/api`, and add `-- sseBroker` to run only matching files. `pnpm --filter <name> test` skips the build that tests need.
- A stop hook runs typecheck and lint. Run `pnpm depcruise` when imports between modules change, and `pnpm knip` when you add or remove files, exports or dependencies.
- The tests do not touch PostgreSQL, Redis or a running API. When you change a migration, trigger, GraphQL plugin, route, event processor or SSE code, also run the real path as described in `docs/verification.md`, and report what you ran and what it showed.

# Things the code does not make obvious

- PostGraphile exposes every new table, column and function in the public API by default. Hide internal ones in `SmartTagsPlugin.ts`. Renaming or dropping one breaks API consumers.
- PostgreSQL triggers write the `eventOutbox` rows, not the worker. They exist only in the SQL files in `packages/db/drizzle/`, and later migrations replace some of them, so find the newest definition.
- Typecheck misses some places that list the realtime event types. To add one, search for both `factionStateChanged` and `FACTION_STATE_CHANGED`, and handle the new type everywhere they appear.

# Conventions

- Change the schema in `packages/db/src/schema.ts` and generate the migration, as described in `docs/database-migrations.md`.
- Use `db.transaction()` when a change needs more than one write.
- Start log messages with a component label, such as `[SSE]`.
- Let names and structure say what the code does. Use comments only to explain why, except in very hard code, dev tools and one-time scripts.
- Use Conventional Commits. semantic-release picks the next version from them.
- `docs/sse.md` is the public contract for SSE, so update it when that behavior changes. When a command or setup step changes, update `docs/contributors.md`.
