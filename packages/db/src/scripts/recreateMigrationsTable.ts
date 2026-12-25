// https://github.com/drizzle-team/drizzle-orm/discussions/1604#discussioncomment-12194312

import { type MigrationConfig, readMigrationFiles } from 'drizzle-orm/migrator'
import type { PgDialect, PgSession } from 'drizzle-orm/pg-core'
import { createDb } from '../db.js'
import path from 'node:path'
import drizzleConfig, { dbEnv, packageRoot } from '../../drizzle.config.js'

const config = {
  ...drizzleConfig,
  migrationsFolder: path.join(packageRoot, 'drizzle'),
  migrationsTable: drizzleConfig.migrations?.table ?? '__drizzle_migrations',
  migrationsSchema: drizzleConfig.migrations?.schema ?? 'drizzle',
} as MigrationConfig

const migrations = readMigrationFiles(config)

const connection = createDb({ connectionString: dbEnv.POSTGRES_CONNECTION_STRING })

const table_name = `${config.migrationsSchema}.${config.migrationsTable}`

async function main() {
  // oxlint-disable-next-line elitehub/no-unsafe-cast -- Drizzle hides these fields from its public types.
  const db = connection as unknown as {
    dialect: PgDialect
    session: PgSession
  }

  console.log('~..................¯\\_(ツ)_/¯..................~')
  console.log('Drizzle Migration Hardsync')
  console.log('~...............................................~')
  console.log(
    'If you `drizzle-kit push` you ruin the migration history.\r\nThis script will drop the migration table and create a new one.'
  )
  console.log('~...............................................~')
  console.log('~...............................................~')

  console.log('... Dropping Existing Migration Table')
  // Drop the migration table if it exists
  await connection.execute(`DROP TABLE IF EXISTS ${table_name}`)
  console.log('... Existing Migration Table Dropped')

  console.log('... Creating Migration Table')
  // Since we pass no migrations, it only creates the table.
  await db.dialect.migrate([], db.session, {
    migrationsFolder: config.migrationsFolder,
    migrationsTable: config.migrationsTable,
    migrationsSchema: config.migrationsSchema,
  })
  console.log('... Migration Table Created')
  console.log(`... Inserting ${migrations.length} Migrations`)

  for (const migration of migrations) {
    console.log(`... Applying migration ${migration.hash}`)

    // Add migration hashes to migration table
    await connection.execute(
      `INSERT INTO ${table_name} (hash, created_at) VALUES ('${migration.hash}', ${migration.folderMillis})`
    )
    console.log(`... Applied migration ${migration.hash}`)
  }

  console.log('~...............................................~')
  console.log('~.. Migration Hardsync Complete! ˶ᵔ ᵕ ᵔ˶........~')
  console.log('~...............................................~')

  process.exit(0)
}

main().catch(console.error)
