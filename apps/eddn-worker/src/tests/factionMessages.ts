import { EventOutbox, Factions, Systems } from '@elitehub/db/schema'
import type { EDDNJournalFSDJumpMessage } from '@elitehub/eddn-contracts'
import { eq, sql } from 'drizzle-orm'
import { db } from '../db/db.js'
import { processFSDJumpEvent } from '../mq/queues/eddn/events/fsdJump.js'

type TestMessage = {
  controller: string
  influences: Record<string, number>
  conflicts?: { sides: [string, string]; status: 'pending' | 'active' | ''; type?: string }[]
}

export const emptyDatabase = () =>
  db.execute(sql`truncate ${Systems}, ${Factions}, ${EventOutbox} cascade`)

/** Processes a message about the only system of the test as if it came from EDDN. */
export const receive = async ({ controller, influences, conflicts = [] }: TestMessage) => {
  await processFSDJumpEvent({
    event: 'FSDJump',
    timestamp: new Date('2026-12-01T12:00:00Z'),
    StarSystem: 'Test System',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
    Body: 'Test System',
    BodyID: 0,
    BodyType: 'Star',
    Population: 1000,
    SystemAllegiance: 'Independent',
    SystemEconomy: '$economy_Agri;',
    SystemSecondEconomy: '$economy_None;',
    SystemGovernment: '$government_Democracy;',
    SystemSecurity: '$SYSTEM_SECURITY_medium;',
    SystemFaction: { Name: controller },
    Factions: Object.entries(influences).map(([name, influence]) => ({
      Name: name,
      Influence: influence,
      Allegiance: 'Independent',
      Government: 'Democracy',
      FactionState: 'None',
      Happiness: '$Faction_HappinessBand2;',
    })),
    Conflicts: conflicts.map(({ sides, status, type = 'war' }) => ({
      WarType: type,
      Status: status,
      Faction1: { Name: sides[0], Stake: '', WonDays: 0 },
      Faction2: { Name: sides[1], Stake: '', WonDays: 0 },
    })),
  } satisfies EDDNJournalFSDJumpMessage)
}

const sortKey = (event: Record<string, unknown>) =>
  `${String(event.factionId)} ${JSON.stringify(event)}`

/** Returns and removes the waiting events of one type, with faction names in place of ids. */
export const takeEvents = async (eventType: string) => {
  const rows = await db.delete(EventOutbox).where(eq(EventOutbox.eventType, eventType)).returning()
  const factions = await db.select({ id: Factions.id, name: Factions.name }).from(Factions)
  const nameById = new Map(factions.map(({ id, name }) => [id, name]))

  const events = rows.map(({ payload }) => {
    const { systemId: _, ...event } = payload as Record<string, unknown>
    return Object.fromEntries(
      Object.entries(event).map(([key, value]) => [key, nameById.get(String(value)) ?? value])
    )
  })
  // Events of one transaction share their createdAt, so the database returns them in any order.
  return events.toSorted((a, b) => sortKey(a).localeCompare(sortKey(b), 'en'))
}
