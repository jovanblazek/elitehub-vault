import { FactionStateHistory } from '@elitehub/db'
import { getTableName, sql } from 'drizzle-orm'
import { db } from '../../../db/db.js'
import logger from '../../../utils/logger.js'

type HistoryRetentionPolicy = {
  table: typeof FactionStateHistory
  retentionDays: number
}

const HISTORY_RETENTION_POLICIES: HistoryRetentionPolicy[] = [
  { table: FactionStateHistory, retentionDays: 30 },
]

// Keeps the newest expired present row of each pair as a baseline,
// so a history range can still show the state at its start.
const deleteExpiredHistory = async ({ table, retentionDays }: HistoryRetentionPolicy) => {
  const cutoff = sql`now() - make_interval(days => ${retentionDays})`
  const result = await db.execute(sql`
    DELETE FROM ${table} h
    WHERE h."createdAt" < ${cutoff}
      AND (
        NOT h."isPresent"
        OR EXISTS (
          SELECT 1 FROM ${table} n
          WHERE n."factionId" = h."factionId"
            AND n."systemId" = h."systemId"
            AND (n."createdAt", n.id) > (h."createdAt", h.id)
            AND n."createdAt" < ${cutoff}
        )
      )
  `)
  return result.rowCount ?? 0
}

export const runHistoryRetention = async () => {
  for (const policy of HISTORY_RETENTION_POLICIES) {
    const tableName = getTableName(policy.table)
    try {
      // Run deletes one at a time so large deletes do not compete for the database
      // oxlint-disable-next-line no-await-in-loop
      const deletedCount = await deleteExpiredHistory(policy)
      logger.info(
        { table: tableName, retentionDays: policy.retentionDays, deletedCount },
        '[EDDN Worker] History retention deleted expired rows'
      )
    } catch (error) {
      logger.error(error, `[EDDN Worker] History retention failed for ${tableName}`)
      throw error
    }
  }
}
