EliteHub Vault ingests Elite Dangerous events from EDDN into PostgreSQL and serves them through a public GraphQL API and an SSE stream.

EDDN → `apps/eddn-listener` → BullMQ → `apps/eddn-worker` → PostgreSQL → `apps/api`

# Checks

- Test one workspace with `pnpm turbo test --filter=@elitehub/api`, and add `-- sseBroker` to run only matching files. `pnpm --filter <name> test` skips the build that tests need.
- `pnpm test:db` runs the worker code and the triggers against the throwaway `db-test` container. Start it with `docker compose up -d db-test`.
- `apps/eddn-listener-rs` is Rust. After a change there or in the two contract packages, run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` in it. The stop hook does not.
- A stop hook runs typecheck, lint, `pnpm depcruise` and `pnpm knip`.
- When a check fails, fix the code. Do not turn off or loosen a rule to pass.
- `pnpm lint` rejects every lint disable comment. If no fix is possible, ask the user to approve an exception for that file and rule in the `overrides` of `.oxlintrc.json`, with a comment that gives the reason.
- `pnpm drizzle:check` fails if `schema.ts` has changes without a migration, and needs no database.
- Custom lint rules live in `packages/lint-rules`, each with a test. Oxlint loads them without a build, so imports there end in `.ts`, not `.js`.

# Verifying against the running app

`pnpm test:db` covers only the worker and its triggers. No other test touches PostgreSQL, and none touches Redis or a running API. When you change a migration, trigger, GraphQL plugin, route, event processor or SSE code, also check it in the running app and report what you ran and what it showed.

1. Run `pnpm docker:up`, `pnpm drizzle:migrate`, then `pnpm dev` in the background. Live EDDN data arrives within seconds. Each worktree gets its own empty database but shares the ports in `.env`, so change them there if they are taken.
2. Query `POST /graphql` (no API key needed), the database, or the SSE stream. For SSE, use `key:generate` and `debug:sse` in `apps/api`.
3. Stop what you started.

# Things the code does not make obvious

- PostGraphile exposes every new table, column and function in the public API by default. Hide internal ones in `SmartTagsPlugin.ts`. Renaming or dropping one breaks API consumers.
- `src/contract.rs` in `apps/eddn-listener-rs` is generated from `packages/eddn-contracts` and `packages/queue-contracts`. After you change those, run its `contract:generate` script and make the Rust code handle the result.
- `apps/eddn-listener` and `apps/eddn-listener-rs` do the same job. Until one is removed, change both.
- PostgreSQL triggers write the `eventOutbox` rows, not the worker. They exist only in the SQL files in `packages/db/drizzle/`, and later migrations replace some of them, so find the newest definition.
- Typecheck misses some places that list the realtime event types. To add one, search for both `factionStateChanged` and `FACTION_STATE_CHANGED`, and handle the new type everywhere they appear.

# Conventions

- Change the schema in `packages/db/src/schema.ts` and generate the migration, as described in `docs/database-migrations.md`.
- Use `db.transaction()` when a change needs more than one write.
- Start log messages with a component label, such as `[SSE]`.
- Let names and structure say what the code does. Use comments only to explain why, except in very hard code, dev tools and one-time scripts.
- Use Conventional Commits. semantic-release picks the next version from them.
- `docs/sse.md` is the public contract for SSE, so update it when that behavior changes. When a command or setup step changes, update `docs/contributors.md`.
