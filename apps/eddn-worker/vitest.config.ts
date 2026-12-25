import { defineConfig } from 'vitest/config'

const DB_TESTS = 'src/**/*.db.test.ts'

// Fixed on purpose: these tests empty their database, so they must never use the one from .env.
const TEST_DATABASE_URL = `postgresql://test:test@127.0.0.1:${process.env.POSTGRES_TEST_PORT ?? 5433}/vault_test`

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: [DB_TESTS],
        },
      },
      {
        test: {
          name: 'db',
          include: [DB_TESTS],
          globalSetup: './src/tests/testDatabase.ts',
          // All files share one database.
          fileParallelism: false,
          env: {
            LOG_LEVEL: 'fatal',
            POSTGRES_CONNECTION_STRING: TEST_DATABASE_URL,
          },
        },
      },
    ],
  },
})
