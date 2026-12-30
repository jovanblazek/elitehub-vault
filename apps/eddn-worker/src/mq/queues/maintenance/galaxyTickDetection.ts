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

// Must cover MAX_TICK_AGE + QUIET_TIME_BEFORE_TICK + RECENT_CHANGE_GAP
const HISTORY_WINDOW = sql.raw(`interval '20 hours'`)

/**
 * The game does not announce the daily BGS tick, but faction states change only during it.
 * A tick starts with the first of several systems whose states changed at about the same time,
 * after a period without such a burst. The time of day is not used, because it moves.
 */
const insertNewGalaxyTick = async () => {
  const result = await db.execute<{ startedAt: string }>(sql`
    WITH observations AS (
      SELECT "systemId", "observedAt",
        lag("observedAt") OVER (PARTITION BY "systemId" ORDER BY "observedAt") AS "previousObservedAt"
      FROM ${FactionStateHistory}
      WHERE "createdAt" > now() - ${HISTORY_WINDOW}
      GROUP BY "systemId", "observedAt"
    ), "recentObservations" AS MATERIALIZED (
      SELECT "systemId", "observedAt"
      FROM observations
      WHERE "observedAt" - "previousObservedAt" <= ${RECENT_CHANGE_GAP}
    ), "stateChanges" AS MATERIALIZED (
      SELECT DISTINCT o."systemId", o."observedAt"
      FROM "recentObservations" o
      JOIN ${FactionStateHistory} h
        ON h."systemId" = o."systemId" AND h."observedAt" = o."observedAt"
        AND h."createdAt" > now() - ${HISTORY_WINDOW}
        AND h."isPresent"
      CROSS JOIN LATERAL (
        SELECT p."isPresent", p."activeStates"
        FROM ${FactionStateHistory} p
        WHERE p."factionId" = h."factionId"
          AND p."systemId" = h."systemId"
          AND p."createdAt" < h."createdAt"
        ORDER BY p."createdAt" DESC
        LIMIT 1
      ) previous
      WHERE previous."isPresent" AND previous."activeStates" <> h."activeStates"
    ), bursts AS MATERIALIZED (
      SELECT c."observedAt" AS "startedAt"
      FROM "stateChanges" c
      JOIN "stateChanges" n
        ON n."observedAt" BETWEEN c."observedAt" AND c."observedAt" + ${BURST_WINDOW}
      GROUP BY c."observedAt"
      HAVING count(DISTINCT n."systemId") >= ${SYSTEMS_IN_BURST}
    )
    INSERT INTO ${GalaxyTicks} ("startedAt")
    SELECT b."startedAt"
    FROM bursts b
    WHERE b."startedAt" > now() - ${MAX_TICK_AGE}
      AND NOT EXISTS (
        SELECT 1 FROM ${GalaxyTicks} t
        WHERE t."startedAt" > b."startedAt" - ${MIN_TIME_BETWEEN_TICKS}
      )
      AND NOT EXISTS (
        SELECT 1 FROM bursts earlier
        WHERE earlier."startedAt" < b."startedAt"
          AND earlier."startedAt" >= b."startedAt" - ${QUIET_TIME_BEFORE_TICK}
      )
    ORDER BY b."startedAt"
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
