import { defineConfig } from 'vitest/config'
import { TEST_DATABASE_URL } from './src/testing/testDatabase.js'

const DB_TESTS = 'src/**/*.db.test.ts'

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
          globalSetup: './src/testing/testDatabase.ts',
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
