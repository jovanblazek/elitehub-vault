import type { FactionConflicts } from '@elitehub/db/schema'

type FactionConflictInsertRow = typeof FactionConflicts.$inferInsert

type ConflictPair = Pick<FactionConflictInsertRow, 'factionId' | 'opponentFactionId'>

/**
 * The game may list the two factions of a conflict in any order, but a stored conflict is found by
 * its pair in order. Without this, a message that swaps them would replace the stored conflict and
 * announce the same war as ended and started again.
 */
export const alignWithStoredConflicts = (
  rows: FactionConflictInsertRow[],
  storedPairs: ConflictPair[]
): FactionConflictInsertRow[] =>
  rows.map((row) => {
    const isStoredSwapped = storedPairs.some(
      (stored) =>
        stored.factionId === row.opponentFactionId && stored.opponentFactionId === row.factionId
    )
    return isStoredSwapped ? swapSides(row) : row
  })

const swapSides = (row: FactionConflictInsertRow): FactionConflictInsertRow => ({
  ...row,
  factionId: row.opponentFactionId!,
  opponentFactionId: row.factionId,
  factionWonDays: row.opponentWonDays,
  opponentWonDays: row.factionWonDays,
  factionStake: row.opponentStake,
  opponentStake: row.factionStake,
  factionStakeStationId: row.opponentStakeStationId,
  opponentStakeStationId: row.factionStakeStationId,
})
