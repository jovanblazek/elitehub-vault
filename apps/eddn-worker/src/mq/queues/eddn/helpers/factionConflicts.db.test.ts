import assert from 'node:assert/strict'
import { FactionConflicts } from '@elitehub/db/schema'
import { beforeEach, test } from 'vitest'
import { db } from '../../../../db/db.js'
import { emptyDatabase, receive } from '../../../../testing/factionMessages.js'

const A = 'Faction A'
const B = 'Faction B'
const C = 'Faction C'
const D = 'Faction D'
const system = { controller: A, influences: { [A]: 0.4, [B]: 0.1, [C]: 0.1, [D]: 0.1 } }
const longAgo = new Date(0)

beforeEach(async () => {
  await emptyDatabase()
})

test('updatedAt moves only for a conflict that changed', async () => {
  const unchanged = { sides: [C, D] as [string, string], status: 'active' as const }
  await receive({ ...system, conflicts: [{ sides: [A, B], status: 'pending' }, unchanged] })
  await db.update(FactionConflicts).set({ updatedAt: longAgo })

  await receive({ ...system, conflicts: [{ sides: [A, B], status: 'active' }, unchanged] })

  const conflicts = await db.select().from(FactionConflicts).orderBy(FactionConflicts.updatedAt)
  assert.equal(conflicts.length, 2)
  assert.deepEqual(conflicts[0].updatedAt, longAgo)
  assert.equal(conflicts[0].status, 'Active')
  assert.ok(conflicts[1].updatedAt > longAgo)
})

test('a conflict that is no longer listed is removed, and an unchanged one stays', async () => {
  const unchanged = { sides: [C, D] as [string, string], status: 'active' as const }
  await receive({ ...system, conflicts: [{ sides: [A, B], status: 'active' }, unchanged] })
  const before = await db.select().from(FactionConflicts)

  await receive({ ...system, conflicts: [unchanged] })

  const after = await db.select().from(FactionConflicts)
  assert.equal(after.length, 1)
  assert.deepEqual(
    after,
    before.filter(({ id }) => id === after[0].id)
  )
})
