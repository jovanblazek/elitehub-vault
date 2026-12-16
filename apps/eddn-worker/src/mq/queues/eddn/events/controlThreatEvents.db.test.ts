import assert from 'node:assert/strict'
import { beforeEach, test } from 'vitest'
import { emptyDatabase, receive, takeEvents } from '../../../../testing/factionMessages.js'

const A = 'Faction A'
const B = 'Faction B'
const C = 'Faction C'

const takeThreatEvents = () => takeEvents('factionControlThreatChanged')

beforeEach(async () => {
  await emptyDatabase()
})

test('a gap of exactly 0.10 is a threat, and it clears when the gap grows', async () => {
  await receive({ controller: A, influences: { [A]: 0.6, [B]: 0.3 } })
  assert.deepEqual(await takeThreatEvents(), [])

  await receive({ controller: A, influences: { [A]: 0.4, [B]: 0.3 } })
  assert.deepEqual(await takeThreatEvents(), [
    { factionId: A, status: 'entered', challengerFactionId: B, gap: 0.1, threshold: 0.1 },
  ])

  await receive({ controller: A, influences: { [A]: 0.42, [B]: 0.35 } })
  assert.deepEqual(await takeThreatEvents(), [])

  await receive({ controller: A, influences: { [A]: 0.5, [B]: 0.25 } })
  assert.deepEqual(await takeThreatEvents(), [
    { factionId: A, status: 'cleared', challengerFactionId: B, gap: 0.25, threshold: 0.1 },
  ])
})

test('a clear takeover is no threat', async () => {
  await receive({ controller: A, influences: { [A]: 0.6, [B]: 0.3 } })
  await receive({ controller: B, influences: { [A]: 0.3, [B]: 0.6 } })

  assert.deepEqual(await takeThreatEvents(), [])
})

test('a faction that takes over a close race hears about the threat', async () => {
  await receive({ controller: A, influences: { [A]: 0.45, [B]: 0.4 } })
  await takeThreatEvents()

  await receive({ controller: B, influences: { [A]: 0.4, [B]: 0.45 } })
  assert.deepEqual(await takeThreatEvents(), [
    { factionId: B, status: 'entered', challengerFactionId: A, gap: 0.05, threshold: 0.1 },
  ])
})

test('a threat does not clear while another close challenger takes the place of the first', async () => {
  await receive({ controller: A, influences: { [A]: 0.4, [B]: 0.35, [C]: 0.2 } })
  await takeThreatEvents()

  await receive({ controller: A, influences: { [A]: 0.4, [C]: 0.35 } })
  assert.deepEqual(await takeThreatEvents(), [])
})

test('a threat clears when the only challenger leaves', async () => {
  await receive({ controller: A, influences: { [A]: 0.45, [B]: 0.4 } })
  await takeThreatEvents()

  await receive({ controller: A, influences: { [A]: 1 } })
  assert.deepEqual(await takeThreatEvents(), [
    { factionId: A, status: 'cleared', challengerFactionId: B, gap: 0.05, threshold: 0.1 },
  ])
})
