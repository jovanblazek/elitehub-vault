import assert from 'node:assert/strict'
import { Factions, FactionStateHistory, GalaxyTicks, Systems } from '@elitehub/db/schema'
import { Allegiance, FactionGovernment, FactionState } from '@elitehub/db'
import { sql } from 'drizzle-orm'
import { beforeEach, test } from 'vitest'
import { db } from '../db/db.js'
import { runGalaxyTickDetection } from '../mq/queues/maintenance/galaxyTickDetection.js'
import { emptyDatabase, takeEvents } from './factionMessages.js'

const testStart = Date.now()
const minutesAgo = (minutes: number) => new Date(testStart - minutes * 60_000)

let factionId: string
let nextSystemAddress = 1

beforeEach(async () => {
  await emptyDatabase()
  await db.execute(sql`truncate ${GalaxyTicks}`)
  const [faction] = await db
    .insert(Factions)
    .values({
      name: 'Faction A',
      government: FactionGovernment.Democracy,
      allegiance: Allegiance.Independent,
    })
    .returning()
  assert.ok(faction)
  factionId = faction.id
})

/** Records a change without a new state, and then a new state, in a system of its own. */
const recordStateChange = async ({
  previousChange,
  stateChange,
}: {
  previousChange: number
  stateChange: number
}) => {
  const systemAddress = nextSystemAddress++
  const [system] = await db
    .insert(Systems)
    .values({ name: `System ${systemAddress}`, systemAddress, x: 0, y: 0, z: 0 })
    .returning()
  assert.ok(system)

  const historyRow = (minutes: number, activeStates: FactionState[]) => ({
    factionId,
    systemId: system.id,
    isPresent: true,
    influence: 0.5,
    activeStates,
    pendingStates: [],
    recoveringStates: [],
    activeStatesRaw: [],
    pendingStatesRaw: [],
    recoveringStatesRaw: [],
    observedAt: minutesAgo(minutes),
    createdAt: minutesAgo(minutes),
  })
  await db
    .insert(FactionStateHistory)
    .values([historyRow(previousChange, []), historyRow(stateChange, [FactionState.Boom])])
}

const recordBurst = async (startedMinutesAgo: number) => {
  for (const offset of [0, 5, 10]) {
    await recordStateChange({
      previousChange: startedMinutesAgo + 60,
      stateChange: startedMinutesAgo - offset,
    })
  }
}

const getTickStarts = async () => (await db.select().from(GalaxyTicks)).map((t) => t.startedAt)

test('a tick starts at the first state change of a burst and is announced once', async () => {
  await recordBurst(20)

  await runGalaxyTickDetection()
  await runGalaxyTickDetection()

  assert.deepEqual(await getTickStarts(), [minutesAgo(20)])
  const events = await takeEvents('galaxyTickDetected')
  assert.equal(events.length, 1)
  assert.deepEqual(new Date(String(events[0]?.startedAt)), minutesAgo(20))
})

test('state changes in two systems are not a tick', async () => {
  await recordStateChange({ previousChange: 60, stateChange: 20 })
  await recordStateChange({ previousChange: 60, stateChange: 15 })

  await runGalaxyTickDetection()

  assert.deepEqual(await getTickStarts(), [])
})

test('state changes found long after the previous change are not a tick', async () => {
  for (const stateChange of [20, 15, 10]) {
    await recordStateChange({ previousChange: 9 * 60, stateChange })
  }

  await runGalaxyTickDetection()

  assert.deepEqual(await getTickStarts(), [])
})

test('a burst that continues an earlier one is not a tick', async () => {
  // The first burst is too old to be a new tick itself.
  await recordBurst(13 * 60)
  await recordBurst(11 * 60)

  await runGalaxyTickDetection()

  assert.deepEqual(await getTickStarts(), [])
})

test('a burst soon after the last tick is not a new tick', async () => {
  const lastTick = minutesAgo(10 * 60)
  await db.insert(GalaxyTicks).values({ startedAt: lastTick })
  await recordBurst(20)

  await runGalaxyTickDetection()

  assert.deepEqual(await getTickStarts(), [lastTick])
})
