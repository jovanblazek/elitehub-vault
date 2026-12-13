import { isDeepStrictEqual } from 'node:util'
import type { FactionState, FactionStateHistory, FactionStates } from '@elitehub/db/schema'
import type {
  EDDNJournalFSDJumpMessage,
  EDDNJournalLocationMessage,
} from '@elitehub/eddn-contracts'
import { mapHappiness, mapFactionState } from '../constants.js'

export type FactionMessage = EDDNJournalLocationMessage | EDDNJournalFSDJumpMessage

export type FactionStateInsertRow = typeof FactionStates.$inferInsert

type FactionStateRow = typeof FactionStates.$inferSelect

export type FactionStateHistoryInsertRow = typeof FactionStateHistory.$inferInsert

const mapFactionStates = (states: { State: string }[] | undefined) =>
  (states ?? [])
    .map((state) => mapFactionState(state.State))
    .filter((state): state is FactionState => Boolean(state))
    .toSorted()

const sortRawStates = <T extends { State: string }>(states: T[] | undefined) =>
  (states ?? []).toSorted((a, b) => a.State.localeCompare(b.State, 'en'))

/**
 * States are sorted so that a message that only reorders them does not count as a change.
 */
export const buildFactionStateWriteRows = (
  systemId: string,
  message: FactionMessage,
  factionIdMap: Record<string, string>
): FactionStateInsertRow[] =>
  (message.Factions ?? []).map((faction) => ({
    factionId: factionIdMap[faction.Name],
    systemId,
    happiness: mapHappiness(faction.Happiness),
    influence: faction.Influence,
    activeStates: mapFactionStates(faction.ActiveStates),
    recoveringStates: mapFactionStates(faction.RecoveringStates),
    pendingStates: mapFactionStates(faction.PendingStates),
    activeStatesRaw: sortRawStates(faction.ActiveStates),
    recoveringStatesRaw: sortRawStates(faction.RecoveringStates),
    pendingStatesRaw: sortRawStates(faction.PendingStates),
  }))

/**
 * Maps the rows that the current-state write really changed to history rows.
 * `id` and `createdAt` are left to database defaults, so nothing from the current row leaks in.
 */
export const buildFactionStateHistoryRows = ({
  systemId,
  observedAt,
  removedFactionIds,
  changedRows,
}: {
  systemId: string
  observedAt: Date
  removedFactionIds: string[]
  changedRows: FactionStateRow[]
}): FactionStateHistoryInsertRow[] => [
  ...removedFactionIds.map((factionId) => ({
    factionId,
    systemId,
    isPresent: false,
    happiness: null,
    influence: null,
    activeStates: null,
    pendingStates: null,
    recoveringStates: null,
    activeStatesRaw: null,
    pendingStatesRaw: null,
    recoveringStatesRaw: null,
    observedAt,
  })),
  ...changedRows.map((row) => ({
    factionId: row.factionId,
    systemId: row.systemId,
    isPresent: true,
    happiness: row.happiness,
    influence: row.influence,
    activeStates: row.activeStates,
    pendingStates: row.pendingStates,
    recoveringStates: row.recoveringStates,
    activeStatesRaw: row.activeStatesRaw,
    pendingStatesRaw: row.pendingStatesRaw,
    recoveringStatesRaw: row.recoveringStatesRaw,
    observedAt,
  })),
]

const PAYLOAD_KEYS = [
  'happiness',
  'influence',
  'activeStates',
  'recoveringStates',
  'pendingStates',
  'activeStatesRaw',
  'recoveringStatesRaw',
  'pendingStatesRaw',
] as const

// Must agree with the SQL payload check in the upsert. jsonb does not keep object key order,
// and isDeepStrictEqual ignores it too.
const hasSamePayload = (a: FactionStateInsertRow, b: FactionStateInsertRow) =>
  PAYLOAD_KEYS.every((key) => isDeepStrictEqual(a[key] ?? null, b[key] ?? null))

/**
 * The upsert returns only written rows, so a changed row that is missing from the result
 * was blocked by the anti-revert check.
 */
export const findRevertBlockedFactionIds = ({
  currentRows,
  incomingRows,
  writtenRows,
}: {
  currentRows: FactionStateRow[]
  incomingRows: FactionStateInsertRow[]
  writtenRows: FactionStateRow[]
}) => {
  const writtenFactionIds = new Set(writtenRows.map(({ factionId }) => factionId))
  const currentByFactionId = new Map(currentRows.map((row) => [row.factionId, row]))

  return incomingRows
    .filter((row) => {
      const current = currentByFactionId.get(row.factionId)
      return (
        current !== undefined &&
        !writtenFactionIds.has(row.factionId) &&
        !hasSamePayload(current, row)
      )
    })
    .map(({ factionId }) => factionId)
}
