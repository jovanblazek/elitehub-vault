import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@elitehub/eddn-contracts': path.resolve(
        currentDir,
        '../../packages/eddn-contracts/src/index.ts'
      ),
      '@elitehub/queue-contracts': path.resolve(
        currentDir,
        '../../packages/queue-contracts/src/index.ts'
      ),
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: 'contract', include: ['contract/*.test.ts'] } },
      { extends: true, test: { name: 'e2e', include: ['contract/e2e/*.test.ts'] } },
    ],
  },
})
