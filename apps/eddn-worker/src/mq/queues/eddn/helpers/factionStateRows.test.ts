import assert from 'node:assert/strict'
import { test } from 'vitest'
import { FactionHappiness, FactionState } from '@elitehub/db/schema'
import {
  buildFactionStateHistoryRows,
  buildFactionStateWriteRows,
  findRevertBlockedFactionIds,
  type FactionMessage,
} from './factionStateRows.js'

const buildMessage = (
  faction: Partial<NonNullable<FactionMessage['Factions']>[number]>
): FactionMessage =>
  ({
    Factions: [
      {
        Name: 'Faction A',
        Allegiance: 'Independent',
        Government: 'Democracy',
        FactionState: 'None',
        Happiness: '$Faction_HappinessBand2;',
        Influence: 0.4,
        ...faction,
      },
    ],
  }) as FactionMessage

test('buildFactionStateWriteRows writes the same row for states in a different order', () => {
  const factionIdMap = { 'Faction A': 'faction-1' }
  const first = buildFactionStateWriteRows(
    'system-1',
    buildMessage({
      ActiveStates: [{ State: 'War' }, { State: 'Boom' }],
      PendingStates: [
        { State: 'Expansion', Trend: 0 },
        { State: 'CivilUnrest', Trend: 0 },
      ],
    }),
    factionIdMap
  )
  const reordered = buildFactionStateWriteRows(
    'system-1',
    buildMessage({
      ActiveStates: [{ State: 'Boom' }, { State: 'War' }],
      PendingStates: [
        { State: 'CivilUnrest', Trend: 0 },
        { State: 'Expansion', Trend: 0 },
      ],
    }),
    factionIdMap
  )

  assert.deepEqual(first, reordered)
  assert.deepEqual(first[0]?.activeStates, [FactionState.Boom, FactionState.War])
  assert.deepEqual(first[0]?.activeStatesRaw, [{ State: 'Boom' }, { State: 'War' }])
})

const observedAt = new Date('2026-12-06T10:00:00.000Z')

test('buildFactionStateHistoryRows writes the new state without current-row metadata', () => {
  const rows = buildFactionStateHistoryRows({
    systemId: 'system-1',
    observedAt,
    removedFactionIds: [],
    changedRows: [
      {
        id: 'state-1',
        factionId: 'faction-1',
        systemId: 'system-1',
        happiness: FactionHappiness.Happy,
        influence: 0.4,
        activeStates: [FactionState.Boom],
        pendingStates: [],
        recoveringStates: [FactionState.War],
        activeStatesRaw: [{ State: 'Boom' }],
        pendingStatesRaw: [],
        recoveringStatesRaw: [{ State: 'War', Trend: 0 }],
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-06T09:59:00.000Z'),
      },
    ],
  })

  assert.deepEqual(rows, [
    {
      factionId: 'faction-1',
      systemId: 'system-1',
      isPresent: true,
      happiness: FactionHappiness.Happy,
      influence: 0.4,
      activeStates: [FactionState.Boom],
      pendingStates: [],
      recoveringStates: [FactionState.War],
      activeStatesRaw: [{ State: 'Boom' }],
      pendingStatesRaw: [],
      recoveringStatesRaw: [{ State: 'War', Trend: 0 }],
      observedAt,
    },
  ])
})

test('buildFactionStateHistoryRows writes absence rows with an explicit NULL payload', () => {
  const rows = buildFactionStateHistoryRows({
    systemId: 'system-1',
    observedAt,
    removedFactionIds: ['faction-2'],
    changedRows: [],
  })

  assert.deepEqual(rows, [
    {
      factionId: 'faction-2',
      systemId: 'system-1',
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
    },
  ])
})

test('findRevertBlockedFactionIds ignores jsonb key order in raw states', () => {
  const [incoming] = buildFactionStateWriteRows(
    'system-1',
    buildMessage({ PendingStates: [{ State: 'Expansion', Trend: 0 }] }),
    { 'Faction A': 'faction-1' }
  )
  assert.ok(incoming)
  // Postgres returns jsonb keys in its own order, not in the order they were written
  const current = {
    id: 'state-1',
    factionId: 'faction-1',
    systemId: 'system-1',
    happiness: FactionHappiness.Happy,
    influence: 0.4,
    activeStates: [],
    pendingStates: [FactionState.Expansion],
    recoveringStates: [],
    activeStatesRaw: [],
    pendingStatesRaw: [{ Trend: 0, State: 'Expansion' }],
    recoveringStatesRaw: [],
    createdAt: observedAt,
    updatedAt: observedAt,
  }

  assert.deepEqual(
    findRevertBlockedFactionIds({
      currentRows: [current],
      incomingRows: [incoming],
      writtenRows: [],
    }),
    []
  )
})
