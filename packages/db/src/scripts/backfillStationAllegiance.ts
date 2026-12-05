/**
 * One-time backfill for issue #32.
 *
 * The worker stored NULL station allegiance when the journal omitted StationAllegiance,
 * which the game does for independent stations. This sets those rows to Independent,
 * but only when the controlling faction is Independent too. Other NULL rows are left alone
 * and reported.
 *
 * Usage:
 *   pnpm --filter @elitehub/db db:backfill-station-allegiance --dry-run
 *   pnpm --filter @elitehub/db db:backfill-station-allegiance [--batch-size=1000] [--pause-ms=200]
 *
 * Deploy the worker fix first, or the worker will keep writing new NULL rows.
 */
// Batches run one at a time on purpose, to limit load on the database
/* oxlint-disable no-await-in-loop */
import { sql } from 'drizzle-orm'
import { createDb } from '../db.js'
import { dbEnv } from '../../drizzle.config.js'

const readNumberArg = (name: string, fallback: number) => {
  const arg = process.argv.find((value) => value.startsWith(`--${name}=`))
  const parsed = arg ? Number(arg.split('=')[1]) : fallback
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`[Backfill] --${name} must be a positive integer`)
  }
  return parsed
}

const isDryRun = process.argv.includes('--dry-run')
const batchSize = readNumberArg('batch-size', 1000)
const pauseMs = readNumberArg('pause-ms', 200)
const maxRetries = 5
// Lock and statement limits keep one batch from blocking worker writes or API reads
const lockTimeout = '2s'
const statementTimeout = '15s'
const LOCK_NOT_AVAILABLE = '55P03'
const QUERY_CANCELED = '57014'

const db = createDb({ connectionString: dbEnv.POSTGRES_CONNECTION_STRING })

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const getErrorCode = (error: unknown): string | undefined => {
  const candidate = (error as { code?: string; cause?: { code?: string } }) ?? {}
  return candidate.code ?? candidate.cause?.code
}

const printSummary = async () => {
  const { rows } = await db.execute<{
    factionAllegiance: string | null
    stations: number
    systems: number
  }>(sql`
    SELECT f.allegiance AS "factionAllegiance",
           count(*)::int AS stations,
           count(DISTINCT s."systemId")::int AS systems
    FROM stations s
    LEFT JOIN factions f ON f.id = s."controllingFactionId"
    WHERE s.allegiance IS NULL
    GROUP BY f.allegiance
    ORDER BY stations DESC
  `)
  console.table(rows)
}

const updateBatch = async (afterId: string | null) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        await tx.execute(sql.raw(`SET LOCAL lock_timeout = '${lockTimeout}'`))
        await tx.execute(sql.raw(`SET LOCAL statement_timeout = '${statementTimeout}'`))
        const { rows } = await tx.execute<{ updated: number; lastId: string | null }>(sql`
          WITH batch AS (
            SELECT s.id
            FROM stations s
            JOIN factions f ON f.id = s."controllingFactionId"
            WHERE s.allegiance IS NULL
              AND f.allegiance = 'Independent'
              AND (${afterId}::uuid IS NULL OR s.id > ${afterId}::uuid)
            ORDER BY s.id
            LIMIT ${batchSize}
          ),
          updated AS (
            UPDATE stations s
            SET allegiance = 'Independent'
            FROM batch
            WHERE s.id = batch.id
              AND s.allegiance IS NULL
            RETURNING s.id
          )
          SELECT (SELECT count(*)::int FROM updated) AS updated,
                 (SELECT max(id::text) FROM batch) AS "lastId"
        `)
        return rows[0]
      })
    } catch (error) {
      const code = getErrorCode(error)
      const isRetryable = code === LOCK_NOT_AVAILABLE || code === QUERY_CANCELED
      if (!isRetryable || attempt >= maxRetries) {
        throw error
      }
      const backoffMs = pauseMs * 2 ** attempt
      console.warn(
        `[Backfill] Batch after ${afterId} failed with ${code}, retrying in ${backoffMs}ms`
      )
      await sleep(backoffMs)
    }
  }
}

const main = async () => {
  console.log(
    '[Backfill] Stations with NULL allegiance, grouped by controlling faction allegiance:'
  )
  await printSummary()

  if (isDryRun) {
    console.log('[Backfill] Dry run, no rows changed')
    return
  }

  let afterId: string | null = null
  let total = 0
  const startedAt = Date.now()

  for (;;) {
    const { updated, lastId } = await updateBatch(afterId)
    if (!lastId) {
      break
    }
    total += updated
    afterId = lastId
    console.log(`[Backfill] Updated ${updated} rows (total ${total}), last id ${lastId}`)
    await sleep(pauseMs)
  }

  console.log(
    `[Backfill] Done. Updated ${total} rows in ${Math.round((Date.now() - startedAt) / 1000)}s`
  )
  console.log('[Backfill] Remaining stations with NULL allegiance:')
  await printSummary()
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('[Backfill] Failed', error)
    process.exit(1)
  })
