import { drizzle } from 'drizzle-orm/node-postgres'

/** PostgreSQL prints a timestamptz in the time zone of the session, so every pool must set this. */
export const UTC_SESSION_OPTIONS = '-c timezone=UTC'

export type DatabaseConnectionConfig = {
  connectionString: string
}

export type DbClient = ReturnType<typeof drizzle>

export const createDb = ({ connectionString }: DatabaseConnectionConfig): DbClient =>
  drizzle({
    connection: {
      connectionString,
      options: UTC_SESSION_OPTIONS,
    },
  })
