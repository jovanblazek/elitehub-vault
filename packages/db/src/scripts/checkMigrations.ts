import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'

const packageRoot = path.resolve(import.meta.dirname, '../..')
// Drizzle Kit writes the missing migration, so give it a copy to keep the real folder clean.
const migrationsCopy = mkdtempSync(path.join(packageRoot, 'node_modules/.migrations-check-'))

try {
  cpSync(path.join(packageRoot, 'drizzle'), migrationsCopy, { recursive: true })
  // Flags instead of drizzle.config.ts, because the config needs a database connection string.
  const result = spawnSync(
    'drizzle-kit',
    [
      'generate',
      '--dialect=postgresql',
      '--schema=./src/schema.ts',
      `--out=${path.relative(packageRoot, migrationsCopy)}`,
      '--casing=camelCase',
    ],
    { cwd: packageRoot, encoding: 'utf8' }
  )

  if (result.error) {
    throw result.error
  }

  // The exit code is 0 even when a renamed column needs an answer that CI cannot give.
  if (!result.stdout.includes('No schema changes')) {
    console.error(`${result.stdout}\n${result.stderr}`)
    console.error('schema.ts has changes without a migration. Run `pnpm drizzle:generate`.')
    process.exitCode = 1
  }
} finally {
  rmSync(migrationsCopy, { recursive: true, force: true })
}
