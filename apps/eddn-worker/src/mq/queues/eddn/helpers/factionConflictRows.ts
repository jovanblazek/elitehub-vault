import type { FactionConflicts } from '@elitehub/db/schema'

type FactionConflictInsertRow = typeof FactionConflicts.$inferInsert

type ConflictPair = Pick<FactionConflictInsertRow, 'factionId' | 'opponentFactionId'>

type ConflictSides = {
  factionId: string
  opponentFactionId: string
} & Pick<
  FactionConflictInsertRow,
  | 'factionWonDays'
  | 'opponentWonDays'
  | 'factionStake'
  | 'opponentStake'
  | 'factionStakeStationId'
  | 'opponentStakeStationId'
>

/**
 * The game may list the two factions of a conflict in any order, but a stored conflict is found by
 * its pair in order. Without this, a message that swaps them would replace the stored conflict and
 * announce the same war as ended and started again.
 */
export const alignWithStoredConflicts = <Row extends ConflictSides>(
  rows: Row[],
  storedPairs: ConflictPair[]
): Row[] =>
  rows.map((row) => {
    const isStoredSwapped = storedPairs.some(
      (stored) =>
        stored.factionId === row.opponentFactionId && stored.opponentFactionId === row.factionId
    )
    return isStoredSwapped ? swapSides(row) : row
  })

const swapSides = <Row extends ConflictSides>(row: Row): Row => ({
  ...row,
  factionId: row.opponentFactionId,
  opponentFactionId: row.factionId,
  factionWonDays: row.opponentWonDays,
  opponentWonDays: row.factionWonDays,
  factionStake: row.opponentStake,
  opponentStake: row.factionStake,
  factionStakeStationId: row.opponentStakeStationId,
  opponentStakeStationId: row.factionStakeStationId,
})
