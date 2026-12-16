// oxlint-disable no-await-in-loop
import {
  Factions,
  SystemFactions,
  FactionStates,
  FactionStateHistory,
  FactionConflicts,
  Stations,
  Systems,
} from '@elitehub/db/schema'
import { eq, and, inArray, notInArray, sql } from 'drizzle-orm'
import {
  FactionsInsertSchema,
  FactionStatesInsertSchema,
  FactionStateHistoryInsertSchema,
  FactionConflictsInsertSchema,
} from '../validationSchemas.js'
import {
  mapGovernment,
  mapAllegiance,
  mapFactionConflictType,
  mapFactionConflictStatus,
} from '../constants.js'
import type { Transaction } from './systemHelpers.js'
import {
  buildFactionStateHistoryRows,
  buildFactionStateWriteRows,
  type FactionMessage,
  type FactionStateHistoryInsertRow,
} from './factionStateRows.js'
import { alignWithStoredConflicts } from './factionConflictRows.js'
import logger from '../../../../utils/logger.js'

/**
 * Upserts factions and returns the inserted/updated factions
 */
export const upsertFactions = async (
  tx: Transaction,
  messageFactions: { Name: string; Government: string; Allegiance: string }[]
) => {
  if (!messageFactions || messageFactions.length === 0) {
    return []
  }

  const factionsData = messageFactions.map((faction) => ({
    name: faction.Name,
    government: mapGovernment(faction.Government),
    allegiance: mapAllegiance(faction.Allegiance),
  }))

  const validatedFactionsData = FactionsInsertSchema.array().parse(factionsData)

  const factions = await tx
    .insert(Factions)
    .values(validatedFactionsData)
    .onConflictDoUpdate({
      target: [Factions.name],
      set: {
        government: sql`excluded."government"`,
        allegiance: sql`excluded."allegiance"`,
        updatedAt: new Date(),
      },
    })
    .returning() // No setWhere possible because we need returning()

  return factions
}

/**
 * Creates a map of faction names to their IDs
 */
const createFactionIdMap = (factions: { id: string; name: string }[]) =>
  factions.reduce(
    (acc, faction) => {
      acc[faction.name] = faction.id
      return acc
    },
    {} as Record<string, string>
  )

/**
 * Upserts system factions associations and cleans up stale ones
 */
const upsertSystemFactions = async (
  tx: Transaction,
  systemId: string,
  factions: { id: string }[]
) => {
  await tx
    .insert(SystemFactions)
    .values(factions.map(({ id }) => ({ systemId, factionId: id })))
    .onConflictDoNothing()

  await tx.delete(SystemFactions).where(
    and(
      eq(SystemFactions.systemId, systemId),
      notInArray(
        SystemFactions.factionId,
        factions.map(({ id }) => id)
      )
    )
  )
}

/**
 * Cleans up faction states for factions no longer in the system and returns their faction IDs
 */
const cleanupFactionStates = async (
  tx: Transaction,
  systemId: string,
  factions: { id: string }[]
) => {
  const removedRows = await tx
    .delete(FactionStates)
    .where(
      and(
        eq(FactionStates.systemId, systemId),
        notInArray(
          FactionStates.factionId,
          factions.map(({ id }) => id)
        )
      )
    )
    .returning({ factionId: FactionStates.factionId })

  return removedRows.map(({ factionId }) => factionId)
}

const syncSystemControllingFaction = async (
  tx: Transaction,
  systemId: string,
  controllingFactionId: string | null
) => {
  if (controllingFactionId === null) {
    return
  }

  await tx
    .update(Systems)
    .set({
      controllingFactionId,
      updatedAt: new Date(),
    })
    .where(eq(Systems.id, systemId))
}

// After the BGS tick, some players send pre-tick data for a few hours.
// A real return to an earlier state needs at least one more tick, so it is only accepted
// once the current state is older than the recent-change window.
const ANTI_REVERT_RECENT_CHANGE_WINDOW = sql.raw(`interval '12 hours'`)
const ANTI_REVERT_HISTORY_LOOKBACK = sql.raw(`interval '48 hours'`)

const payloadChanged = sql`(
  "factionStates"."happiness" IS DISTINCT FROM excluded."happiness"
  OR "factionStates"."influence" IS DISTINCT FROM excluded."influence"
  OR "factionStates"."activeStates" IS DISTINCT FROM excluded."activeStates"
  OR "factionStates"."recoveringStates" IS DISTINCT FROM excluded."recoveringStates"
  OR "factionStates"."pendingStates" IS DISTINCT FROM excluded."pendingStates"
  OR "factionStates"."activeStatesRaw" IS DISTINCT FROM excluded."activeStatesRaw"
  OR "factionStates"."recoveringStatesRaw" IS DISTINCT FROM excluded."recoveringStatesRaw"
  OR "factionStates"."pendingStatesRaw" IS DISTINCT FROM excluded."pendingStatesRaw"
)`

const revertsRecentChange = sql`(
  "factionStates"."updatedAt" > now() - ${ANTI_REVERT_RECENT_CHANGE_WINDOW}
  AND EXISTS (
    SELECT 1 FROM "factionStateHistory" h
    WHERE h."factionId" = "factionStates"."factionId"
      AND h."systemId" = "factionStates"."systemId"
      AND h."createdAt" < "factionStates"."updatedAt"
      AND h."createdAt" >= "factionStates"."updatedAt" - ${ANTI_REVERT_HISTORY_LOOKBACK}
      AND h."influence" = excluded."influence"
      AND h."happiness" IS NOT DISTINCT FROM excluded."happiness"
      AND h."activeStates" = excluded."activeStates"
      AND h."recoveringStates" = excluded."recoveringStates"
      AND h."pendingStates" = excluded."pendingStates"
      AND h."activeStatesRaw" = excluded."activeStatesRaw"
      AND h."recoveringStatesRaw" = excluded."recoveringStatesRaw"
      AND h."pendingStatesRaw" = excluded."pendingStatesRaw"
  )
)`

/**
 * Upserts faction states for all factions in the system.
 * Returns only rows that were inserted or really updated. `setWhere` skips rows with an
 * unchanged payload and rows that would revert a recent change.
 */
const upsertFactionStates = async (
  tx: Transaction,
  systemId: string,
  message: FactionMessage,
  factionIdMap: Record<string, string>
) => {
  const factionStatesData = buildFactionStateWriteRows(systemId, message, factionIdMap)
  const validatedFactionStatesData = FactionStatesInsertSchema.array().parse(factionStatesData)

  return tx
    .insert(FactionStates)
    .values(validatedFactionStatesData)
    .onConflictDoUpdate({
      target: [FactionStates.factionId, FactionStates.systemId],
      set: {
        happiness: sql`excluded."happiness"`,
        influence: sql`excluded."influence"`,
        activeStates: sql`excluded."activeStates"`,
        recoveringStates: sql`excluded."recoveringStates"`,
        pendingStates: sql`excluded."pendingStates"`,
        activeStatesRaw: sql`excluded."activeStatesRaw"`,
        recoveringStatesRaw: sql`excluded."recoveringStatesRaw"`,
        pendingStatesRaw: sql`excluded."pendingStatesRaw"`,
        updatedAt: new Date(),
      },
      setWhere: sql`${payloadChanged} AND NOT ${revertsRecentChange}`,
    })
    .returning()
}

const insertFactionStateHistory = async (
  tx: Transaction,
  historyRows: FactionStateHistoryInsertRow[]
) => {
  if (historyRows.length === 0) {
    return
  }

  const validatedHistoryRows = FactionStateHistoryInsertSchema.array().parse(historyRows)
  await tx.insert(FactionStateHistory).values(validatedHistoryRows)
}

/**
 * Finds a faction ID by name
 */
const findFactionId = async (tx: Transaction, name: string) => {
  const result = await tx
    .select({ id: Factions.id })
    .from(Factions)
    .where(eq(Factions.name, name))
    .limit(1)

  return result[0]?.id ?? null
}

/**
 * Finds a station ID by name
 */
const findStationId = async (
  tx: Transaction,
  {
    name,
    systemId,
  }: {
    name: string
    systemId: string
  }
) => {
  if (!name) return null

  const result = await tx
    .select({ id: Stations.id })
    .from(Stations)
    .where(and(eq(Stations.name, name), eq(Stations.systemId, systemId)))
    .limit(1)

  return result[0]?.id ?? null
}

const conflictChanged = sql`(
  "factionConflicts"."type" IS DISTINCT FROM excluded."type"
  OR "factionConflicts"."status" IS DISTINCT FROM excluded."status"
  OR "factionConflicts"."factionWonDays" IS DISTINCT FROM excluded."factionWonDays"
  OR "factionConflicts"."opponentWonDays" IS DISTINCT FROM excluded."opponentWonDays"
  OR "factionConflicts"."factionStake" IS DISTINCT FROM excluded."factionStake"
  OR "factionConflicts"."factionStakeStationId" IS DISTINCT FROM excluded."factionStakeStationId"
  OR "factionConflicts"."opponentStake" IS DISTINCT FROM excluded."opponentStake"
  OR "factionConflicts"."opponentStakeStationId" IS DISTINCT FROM excluded."opponentStakeStationId"
)`

/**
 * Upserts faction conflicts and cleans up stale ones.
 * `setWhere` skips unchanged conflicts, so `updatedAt` tells when a conflict last changed.
 */
const upsertFactionConflicts = async (
  tx: Transaction,
  systemId: string,
  message: FactionMessage
) => {
  if (!message.Conflicts || message.Conflicts.length === 0) {
    // Clean up all conflicts for this system if none exist
    await tx.delete(FactionConflicts).where(eq(FactionConflicts.systemId, systemId))
    return
  }

  const conflictsData = []

  for (const conflict of message.Conflicts) {
    const faction1Id = await findFactionId(tx, conflict.Faction1.Name)
    const faction2Id = await findFactionId(tx, conflict.Faction2.Name)

    if (!faction1Id || !faction2Id) {
      logger.warn(
        { faction1: conflict.Faction1.Name, faction2: conflict.Faction2.Name },
        '[EDDN Worker] Could not find factions for conflict'
      )
      continue
    }

    const factionStakeStationId = await findStationId(tx, {
      name: conflict.Faction1.Stake,
      systemId,
    })
    const opponentStakeStationId = await findStationId(tx, {
      name: conflict.Faction2.Stake,
      systemId,
    })

    conflictsData.push({
      systemId,
      factionId: faction1Id,
      opponentFactionId: faction2Id,
      type: mapFactionConflictType(conflict.WarType),
      status: mapFactionConflictStatus(conflict.Status),
      factionWonDays: conflict.Faction1.WonDays,
      opponentWonDays: conflict.Faction2.WonDays,
      factionStake: conflict.Faction1.Stake,
      factionStakeStationId,
      opponentStake: conflict.Faction2.Stake,
      opponentStakeStationId,
    })
  }

  if (conflictsData.length === 0) {
    await tx.delete(FactionConflicts).where(eq(FactionConflicts.systemId, systemId))
    return
  }

  const storedConflicts = await tx
    .select({
      id: FactionConflicts.id,
      factionId: FactionConflicts.factionId,
      opponentFactionId: FactionConflicts.opponentFactionId,
    })
    .from(FactionConflicts)
    .where(eq(FactionConflicts.systemId, systemId))

  const validatedConflictsData = FactionConflictsInsertSchema.array().parse(
    alignWithStoredConflicts(conflictsData, storedConflicts)
  )

  await tx
    .insert(FactionConflicts)
    .values(validatedConflictsData)
    .onConflictDoUpdate({
      target: [
        FactionConflicts.systemId,
        FactionConflicts.factionId,
        FactionConflicts.opponentFactionId,
      ],
      set: {
        type: sql`excluded."type"`,
        status: sql`excluded."status"`,
        factionWonDays: sql`excluded."factionWonDays"`,
        opponentWonDays: sql`excluded."opponentWonDays"`,
        factionStake: sql`excluded."factionStake"`,
        factionStakeStationId: sql`excluded."factionStakeStationId"`,
        opponentStake: sql`excluded."opponentStake"`,
        opponentStakeStationId: sql`excluded."opponentStakeStationId"`,
        updatedAt: new Date(),
      },
      setWhere: conflictChanged,
    })

  const staleIds = storedConflicts
    .filter(
      (stored) =>
        !validatedConflictsData.some(
          (row) =>
            row.factionId === stored.factionId && row.opponentFactionId === stored.opponentFactionId
        )
    )
    .map(({ id }) => id)
  if (staleIds.length > 0) {
    await tx.delete(FactionConflicts).where(inArray(FactionConflicts.id, staleIds))
  }
}

const getFactionsObservedAt = async (tx: Transaction, systemId: string) => {
  const [system] = await tx
    .select({ factionsObservedAt: Systems.factionsObservedAt })
    .from(Systems)
    .where(eq(Systems.id, systemId))

  return system?.factionsObservedAt ?? null
}

const setFactionsObservedAt = async (tx: Transaction, systemId: string, observedAt: Date) => {
  await tx.update(Systems).set({ factionsObservedAt: observedAt }).where(eq(Systems.id, systemId))
}

/**
 * Compares the controlling faction with its strongest rival, and announces a threat that starts or ends
 */
const refreshControlThreat = async (tx: Transaction, systemId: string) => {
  await tx.execute(sql`select public.refresh_system_faction_control_threat(${systemId})`)
}

/**
 * Processes all faction-related data for a system
 */
export const processFactionsData = async (
  tx: Transaction,
  message: FactionMessage,
  systemId: string
) => {
  if (!message.Factions || message.Factions.length === 0) {
    return
  }

  // BullMQ delivers the timestamp as a string
  const messageTimestamp = new Date(message.timestamp)
  const factionsObservedAt = await getFactionsObservedAt(tx, systemId)
  if (factionsObservedAt && messageTimestamp < factionsObservedAt) {
    logger.info(
      { systemId, messageTimestamp, factionsObservedAt },
      '[EDDN Worker] Skipped stale faction data'
    )
    return
  }
  await setFactionsObservedAt(tx, systemId, messageTimestamp)

  const factions = await upsertFactions(tx, message.Factions)
  const factionIdMap = createFactionIdMap(factions)
  const controllingFactionId = message.SystemFaction?.Name
    ? (factionIdMap[message.SystemFaction.Name] ?? null)
    : null

  await upsertSystemFactions(tx, systemId, factions)
  const removedFactionIds = await cleanupFactionStates(tx, systemId, factions)
  await syncSystemControllingFaction(tx, systemId, controllingFactionId)
  const changedRows = await upsertFactionStates(tx, systemId, message, factionIdMap)
  // Counts unchanged rows and blocked reverts together. Debug, because most messages change nothing.
  logger.debug(
    { systemId, notWrittenCount: message.Factions.length - changedRows.length },
    '[EDDN Worker] Faction state rows not written'
  )
  await insertFactionStateHistory(
    tx,
    buildFactionStateHistoryRows({
      systemId,
      observedAt: messageTimestamp,
      removedFactionIds,
      changedRows,
    })
  )
  await upsertFactionConflicts(tx, systemId, message)
  // Last, because any earlier it would judge a mix of this message and the one before it.
  await refreshControlThreat(tx, systemId)
}
