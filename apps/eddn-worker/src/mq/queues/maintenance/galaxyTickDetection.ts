import { FactionStateHistory, GalaxyTicks } from '@elitehub/db'
import { sql } from 'drizzle-orm'
import { db } from '../../../db/db.js'
import logger from '../../../utils/logger.js'

const SYSTEMS_IN_BURST = 3
const BURST_WINDOW = sql.raw(`interval '30 minutes'`)
const QUIET_TIME_BEFORE_TICK = sql.raw(`interval '3 hours'`)
const MIN_TIME_BETWEEN_TICKS = sql.raw(`interval '12 hours'`)
const MAX_TICK_AGE = sql.raw(`interval '12 hours'`)

// Most state changes are found hours after they happened, so they say nothing about the tick.
// A change is only recent if another change was recorded in the same system shortly before it.
const RECENT_CHANGE_GAP = sql.raw(`interval '4 hours'`)

const HISTORY_WINDOW = sql`(${MAX_TICK_AGE} + ${QUIET_TIME_BEFORE_TICK} + ${RECENT_CHANGE_GAP})`

/**
 * The game does not announce the daily BGS tick, but faction states change only during it.
 * The time of day is not used, because it moves.
 */
const insertNewGalaxyTick = async () => {
  const result = await db.execute<{ startedAt: string }>(sql`
    WITH changes AS (
      SELECT "systemId", "observedAt",
        lag("observedAt") OVER (PARTITION BY "systemId" ORDER BY "observedAt") AS "previousObservedAt"
      FROM ${FactionStateHistory}
      WHERE "createdAt" > now() - ${HISTORY_WINDOW}
      GROUP BY "systemId", "observedAt"
    ), "recentChanges" AS MATERIALIZED (
      SELECT "systemId", "observedAt"
      FROM changes
      WHERE "observedAt" - "previousObservedAt" <= ${RECENT_CHANGE_GAP}
    ), "activeStateChanges" AS MATERIALIZED (
      SELECT DISTINCT recent."systemId", recent."observedAt"
      FROM "recentChanges" recent
      JOIN ${FactionStateHistory} current
        ON current."systemId" = recent."systemId" AND current."observedAt" = recent."observedAt"
        AND current."createdAt" > now() - ${HISTORY_WINDOW}
        AND current."isPresent"
      CROSS JOIN LATERAL (
        SELECT earlier."isPresent", earlier."activeStates"
        FROM ${FactionStateHistory} earlier
        WHERE earlier."factionId" = current."factionId"
          AND earlier."systemId" = current."systemId"
          AND earlier."createdAt" < current."createdAt"
        ORDER BY earlier."createdAt" DESC
        LIMIT 1
      ) previous
      WHERE previous."isPresent" AND previous."activeStates" <> current."activeStates"
    ), bursts AS MATERIALIZED (
      SELECT first."observedAt" AS "startedAt"
      FROM "activeStateChanges" first
      JOIN "activeStateChanges" following
        ON following."observedAt" BETWEEN first."observedAt" AND first."observedAt" + ${BURST_WINDOW}
      GROUP BY first."observedAt"
      HAVING count(DISTINCT following."systemId") >= ${SYSTEMS_IN_BURST}
    )
    INSERT INTO ${GalaxyTicks} ("startedAt")
    SELECT burst."startedAt"
    FROM bursts burst
    WHERE burst."startedAt" > now() - ${MAX_TICK_AGE}
      AND NOT EXISTS (
        SELECT 1 FROM ${GalaxyTicks} tick
        WHERE tick."startedAt" > burst."startedAt" - ${MIN_TIME_BETWEEN_TICKS}
      )
      AND NOT EXISTS (
        SELECT 1 FROM bursts earlier
        WHERE earlier."startedAt" < burst."startedAt"
          AND earlier."startedAt" >= burst."startedAt" - ${QUIET_TIME_BEFORE_TICK}
      )
    ORDER BY burst."startedAt"
    LIMIT 1
    ON CONFLICT DO NOTHING
    RETURNING "startedAt"
  `)
  return result.rows[0] ?? null
}

export const runGalaxyTickDetection = async () => {
  const tick = await insertNewGalaxyTick()
  if (tick) {
    logger.info({ startedAt: tick.startedAt }, '[EDDN Worker] Galaxy tick detected')
  }
}
