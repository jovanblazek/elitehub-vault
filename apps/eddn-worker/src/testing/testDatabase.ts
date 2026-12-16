import path from 'node:path'
import { createDb } from '@elitehub/db'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'

const migrationsFolder = path.resolve(import.meta.dirname, '../../../../packages/db/drizzle')

// Fixed on purpose: these tests empty their database, so they must never use the one from .env.
export const TEST_DATABASE_URL = `postgresql://test:test@127.0.0.1:${process.env.POSTGRES_TEST_PORT ?? 5433}/vault_test`

export const setup = async () => {
  const db = createDb({ connectionString: TEST_DATABASE_URL })
  // From scratch, so that an edited migration is tested as it is now.
  await db.execute(sql`drop schema public cascade`)
  await db.execute(sql`create schema public`)
  await migrate(db, {
    migrationsFolder,
    migrationsSchema: 'public',
    migrationsTable: '__drizzle_migrations__',
  })
  await db.$client.end()
}
