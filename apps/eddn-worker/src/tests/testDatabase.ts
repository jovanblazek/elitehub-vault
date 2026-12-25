import path from 'node:path'
import { createDb } from '@elitehub/db'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import type { TestProject } from 'vitest/node'

const migrationsFolder = path.resolve(import.meta.dirname, '../../../../packages/db/drizzle')

export const setup = async ({ config }: TestProject) => {
  const connectionString = config.env.POSTGRES_CONNECTION_STRING
  if (!connectionString) {
    throw new Error('The db project in vitest.config.ts must set POSTGRES_CONNECTION_STRING')
  }

  const db = createDb({ connectionString })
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
