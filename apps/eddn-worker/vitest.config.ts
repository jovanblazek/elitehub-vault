import { defineConfig } from 'vitest/config'

export default defineConfig({
  ssr: {
    resolve: {
      // Workspace packages export src under "source", so tests need no build and never see a stale dist.
      // Vite's own default also has "module", which picks dependency builds that Node cannot load.
      conditions: ['source', 'node', 'development|production'],
    },
  },
  test: {
    dir: 'src',
    environment: 'node',
  },
})
