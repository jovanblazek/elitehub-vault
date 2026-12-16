import assert from 'node:assert/strict'
import { test } from 'vitest'
import { FactionConflictStatus, FactionConflictType } from '@elitehub/db/schema'
import { alignWithStoredConflicts } from './factionConflictRows.js'

const row = {
  systemId: 'system-1',
  type: FactionConflictType.War,
  status: FactionConflictStatus.Active,
  factionId: 'faction-a',
  factionWonDays: 2,
  factionStake: 'Port A',
  factionStakeStationId: 'station-a',
  opponentFactionId: 'faction-b',
  opponentWonDays: 1,
  opponentStake: '',
  opponentStakeStationId: null,
}

test('alignWithStoredConflicts swaps every value of a conflict that is stored the other way round', () => {
  const storedPairs = [{ factionId: 'faction-b', opponentFactionId: 'faction-a' }]

  assert.deepEqual(alignWithStoredConflicts([row], storedPairs), [
    {
      systemId: 'system-1',
      type: FactionConflictType.War,
      status: FactionConflictStatus.Active,
      factionId: 'faction-b',
      factionWonDays: 1,
      factionStake: '',
      factionStakeStationId: null,
      opponentFactionId: 'faction-a',
      opponentWonDays: 2,
      opponentStake: 'Port A',
      opponentStakeStationId: 'station-a',
    },
  ])
})

test('alignWithStoredConflicts keeps new conflicts and conflicts stored in the same order', () => {
  const sameOrder = [{ factionId: 'faction-a', opponentFactionId: 'faction-b' }]
  const otherOpponents = [
    { factionId: 'faction-b', opponentFactionId: 'faction-c' },
    { factionId: 'faction-c', opponentFactionId: 'faction-a' },
  ]

  assert.deepEqual(alignWithStoredConflicts([row], []), [row])
  assert.deepEqual(alignWithStoredConflicts([row], sameOrder), [row])
  assert.deepEqual(alignWithStoredConflicts([row], otherOpponents), [row])
})
