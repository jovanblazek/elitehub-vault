# Verifying Changes Locally

The automated tests do not touch PostgreSQL, Redis or a running API. These steps run the full pipeline.

1. Run `pnpm docker:up`, then `pnpm drizzle:migrate`. Each worktree gets its own empty database, but all of them use the ports in `.env`. If another checkout already holds a port, change it in this worktree's `.env`, also inside `POSTGRES_CONNECTION_STRING`.
2. Start `pnpm dev` in the background. The API is ready when `GET /healthcheck` answers. The listener reads the live EDDN feed, so the first systems arrive within seconds.
3. Check the behavior you changed:
   - GraphQL: send a query that uses it to `POST /graphql`. No API key is needed. Read only `data` and `errors`, because development responses also carry a large `extensions.explain`.
   - Ingestion or triggers: query the affected tables with `docker compose exec db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB" -c "select ..."'`.
   - SSE: create a key with `pnpm --dir apps/api key:generate -- --name local`, connect with `pnpm --dir apps/api debug:sse -- --help`, then change a matching row in the database to trigger an event.
4. Stop the dev processes you started, and run `pnpm docker:down` if you started the containers.

`pnpm dev` loads the root `.env`. To use shell variables instead, including `DOTENV_CONFIG_PATH`, set `TURBO_ENV_MODE=loose`, because Turbo hides them from the tasks it runs.
