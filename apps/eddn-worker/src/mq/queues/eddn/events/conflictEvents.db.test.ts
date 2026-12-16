import assert from 'node:assert/strict'
import { beforeEach, test } from 'vitest'
import { emptyDatabase, receive, takeEvents } from '../../../../testing/factionMessages.js'

const system = { controller: 'Faction A', influences: { 'Faction A': 0.6, 'Faction B': 0.3 } }
const sides: [string, string] = ['Faction A', 'Faction B']

/** What both factions of the conflict should hear. */
const bothHear = (lifecycle: string, state = 'War') => [
  eventFor('Faction A', 'Faction B', lifecycle, state),
  eventFor('Faction B', 'Faction A', lifecycle, state),
]
const eventFor = (
  factionId: string,
  opponentFactionId: string,
  lifecycle: string,
  state: string
) => ({ factionId, opponentFactionId, stateKind: 'conflict', state, lifecycle })

const takeConflictEvents = () => takeEvents('factionStateChanged')

beforeEach(async () => {
  await emptyDatabase()
})

test('both factions hear about each step of a conflict once', async () => {
  await receive({ ...system, conflicts: [{ sides, status: 'pending' }] })
  assert.deepEqual(await takeConflictEvents(), bothHear('pending'))

  await receive({ ...system, conflicts: [{ sides, status: 'active' }] })
  assert.deepEqual(await takeConflictEvents(), bothHear('active'))

  await receive({ ...system, conflicts: [{ sides, status: '' }] })
  assert.deepEqual(await takeConflictEvents(), bothHear('ended'))
})

test('a conflict that is no longer listed has ended', async () => {
  await receive({ ...system, conflicts: [{ sides, status: 'active' }] })
  await takeConflictEvents()

  await receive(system)
  assert.deepEqual(await takeConflictEvents(), bothHear('ended'))
})

test('a conflict of another type ends the first one', async () => {
  await receive({ ...system, conflicts: [{ sides, status: 'active' }] })
  await takeConflictEvents()

  await receive({ ...system, conflicts: [{ sides, status: 'active', type: 'election' }] })
  assert.deepEqual(await takeConflictEvents(), [
    eventFor('Faction A', 'Faction B', 'active', 'Election'),
    eventFor('Faction A', 'Faction B', 'ended', 'War'),
    eventFor('Faction B', 'Faction A', 'active', 'Election'),
    eventFor('Faction B', 'Faction A', 'ended', 'War'),
  ])
})

test('listing the factions of a conflict the other way round changes nothing', async () => {
  await receive({ ...system, conflicts: [{ sides, status: 'active' }] })
  await takeConflictEvents()

  await receive({ ...system, conflicts: [{ sides: ['Faction B', 'Faction A'], status: 'active' }] })
  assert.deepEqual(await takeConflictEvents(), [])
})
