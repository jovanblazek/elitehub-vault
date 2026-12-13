import { FactionStateHistory } from '@elitehub/db'
import { sql } from 'drizzle-orm'
import { db } from '../../../db/db.js'
import logger from '../../../utils/logger.js'

const FACTION_STATE_HISTORY_RETENTION_DAYS = 30

// Keeps the newest expired present row of each pair as a baseline,
// so a history range can still show the state at its start.
const deleteExpiredFactionStateHistory = async () => {
  const cutoff = sql`now() - make_interval(days => ${FACTION_STATE_HISTORY_RETENTION_DAYS})`
  const result = await db.execute(sql`
    DELETE FROM ${FactionStateHistory} h
    WHERE h."createdAt" < ${cutoff}
      AND (
        NOT h."isPresent"
        OR EXISTS (
          SELECT 1 FROM ${FactionStateHistory} n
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
  try {
    const deletedCount = await deleteExpiredFactionStateHistory()
    logger.info(
      { deletedCount, retentionDays: FACTION_STATE_HISTORY_RETENTION_DAYS },
      '[EDDN Worker] Faction state history retention deleted expired rows'
    )
  } catch (error) {
    logger.error(error, '[EDDN Worker] Faction state history retention failed')
    throw error
  }
}
