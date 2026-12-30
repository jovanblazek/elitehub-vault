import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'
import {
  pgTable,
  uuid,
  timestamp,
  pgEnum,
  jsonb,
  primaryKey,
  customType,
  doublePrecision,
  bigint,
  text,
  boolean,
  unique,
  smallint,
  integer,
  index,
  check,
} from 'drizzle-orm/pg-core'

function enumToPgEnum<T extends Record<string, string>>(myEnum: T) {
  return Object.values(myEnum) as [T[keyof T], ...T[keyof T][]]
}

const citext = customType<{ data: string }>({
  dataType() {
    return 'citext'
  },
})

const cube3 = customType<{ data: [number, number, number] }>({
  dataType() {
    return 'cube'
  },
})

export enum SystemSecurity {
  Anarchy = 'Anarchy',
  Low = 'Low',
  Medium = 'Medium',
  High = 'High',
  LowCriminal = 'LowCriminal',
  MediumCriminal = 'MediumCriminal',
  HighCriminal = 'HighCriminal',
}

export const SystemSecurityEnum = pgEnum('systemSecurityEnum', enumToPgEnum(SystemSecurity))

export enum StationType {
  Coriolis = 'Coriolis',
  Orbis = 'Orbis',
  Ocellus = 'Ocellus',
  Dodec = 'Dodec',
  Outpost = 'Outpost',
  PlanetaryPort = 'PlanetaryPort',
  PlanetaryOutpost = 'PlanetaryOutpost', // Allegedly also used for Stronghold carriers in EDDN
  AsteroidBase = 'AsteroidBase',
  MegaShip = 'MegaShip',
  OnFootSettlement = 'OnFootSettlement',
  // FleetCarrier = 'FleetCarrier', // We do not store fleet carriers
  // SpaceConstructionDepot = 'SpaceConstructionDepot', // We do not store space construction depots
  // PlanetaryConstructionDepot = 'PlanetaryConstructionDepot', // We do not store planetary construction depots
}

export const StationTypeEnum = pgEnum('stationTypeEnum', enumToPgEnum(StationType))

export const stationServiceValues = [
  'apexinterstellar',
  'autodock',
  'bartender',
  'blackmarket',
  'carriermanagement',
  'carriervendor',
  'colonisationcontribution',
  'commodities',
  'contacts',
  'crewlounge',
  'dock',
  'engineer',
  'exploration',
  'facilitator',
  'flightcontroller',
  'frontlinesolutions',
  'livery',
  'materialtrader',
  'missions',
  'missionsgenerated',
  'modulepacks',
  'ondockmission',
  'outfitting',
  'pioneersupplies',
  'powerplay',
  'rearm',
  'refinery',
  'refuel',
  'registeringcolonisation',
  'repair',
  'searchrescue',
  'shipyard',
  'shop',
  'socialspace',
  'stationmenu',
  'stationoperations',
  'techbroker',
  'tuning',
  'underworldcontact',
  'vistagenomics',
] as const

export type StationService = (typeof stationServiceValues)[number]

export const StationServiceEnum = pgEnum('stationServiceEnum', stationServiceValues)

export enum FactionHappiness {
  Elated = 'Elated',
  Happy = 'Happy',
  Discontented = 'Discontented',
  Unhappy = 'Unhappy',
  Despondent = 'Despondent',
}

export const FactionHappinessEnum = pgEnum('factionHappinessEnum', enumToPgEnum(FactionHappiness))

export enum FactionConflictType {
  CivilWar = 'CivilWar',
  Election = 'Election',
  War = 'War',
}

export const FactionConflictTypeEnum = pgEnum(
  'factionConflictTypeEnum',
  enumToPgEnum(FactionConflictType)
)

export enum FactionConflictStatus {
  Pending = 'Pending',
  Active = 'Active',
  Concluded = 'Concluded',
}

export const FactionConflictStatusEnum = pgEnum(
  'factionConflictStatusEnum',
  enumToPgEnum(FactionConflictStatus)
)

export enum FactionGovernment {
  Anarchy = 'Anarchy',
  Communism = 'Communism',
  Confederacy = 'Confederacy',
  Cooperative = 'Cooperative',
  Corporate = 'Corporate',
  Democracy = 'Democracy',
  Dictatorship = 'Dictatorship',
  Feudal = 'Feudal',
  Imperial = 'Imperial',
  Patronage = 'Patronage',
  Prison = 'Prison',
  PrisonColony = 'PrisonColony',
  Theocracy = 'Theocracy',
  Workshop = 'Workshop',
  // Megaconstruction = 'Megaconstruction',  // We do not store construction sites/colonization ships
  // Carrier = 'Carrier',  // We do not store fleet carriers
}

export const FactionGovernmentEnum = pgEnum(
  'factionGovernmentEnum',
  enumToPgEnum(FactionGovernment)
)

export enum Economy {
  Agriculture = 'Agriculture',
  Colony = 'Colony',
  Damaged = 'Damaged',
  Engineer = 'Engineer',
  Extraction = 'Extraction',
  HighTech = 'HighTech',
  Industrial = 'Industrial',
  Military = 'Military',
  Prison = 'Prison',
  PrivateEnterprise = 'PrivateEnterprise',
  Refinery = 'Refinery',
  Repair = 'Repair',
  Rescue = 'Rescue',
  Service = 'Service',
  Terraforming = 'Terraforming',
  Tourism = 'Tourism',
}

export const EconomyEnum = pgEnum('economyEnum', enumToPgEnum(Economy))

export enum Allegiance {
  Alliance = 'Alliance',
  Empire = 'Empire',
  Federation = 'Federation',
  Independent = 'Independent',
  Pirate = 'Pirate',
  PilotsFederation = 'PilotsFederation',
  Thargoids = 'Thargoids',
  Guardians = 'Guardians',
}

export const AllegianceEnum = pgEnum('allegianceEnum', enumToPgEnum(Allegiance))

export enum FactionState {
  Blight = 'Blight',
  Boom = 'Boom',
  Bust = 'Bust',
  CivilLiberty = 'CivilLiberty',
  CivilUnrest = 'CivilUnrest',
  CivilWar = 'CivilWar',
  ColdWar = 'ColdWar',
  Colonisation = 'Colonisation',
  Drought = 'Drought',
  Election = 'Election',
  Expansion = 'Expansion',
  Famine = 'Famine',
  HistoricEvent = 'HistoricEvent',
  Incursion = 'Incursion',
  Infested = 'Infested',
  InfrastructureFailure = 'InfrastructureFailure',
  Investment = 'Investment',
  Lockdown = 'Lockdown',
  NaturalDisaster = 'NaturalDisaster',
  Outbreak = 'Outbreak',
  PirateAttack = 'PirateAttack',
  PublicHoliday = 'PublicHoliday',
  Revolution = 'Revolution',
  Retreat = 'Retreat',
  TechnologicalLeap = 'TechnologicalLeap',
  TerroristAttack = 'TerroristAttack',
  TradeWar = 'TradeWar',
  War = 'War',
}

export const FactionStateEnum = pgEnum('factionStateEnum', enumToPgEnum(FactionState))

export enum PowerplayState {
  Unoccupied = 'Unoccupied',
  Stronghold = 'Stronghold',
  Exploited = 'Exploited',
  Fortified = 'Fortified',
}

export const PowerplayStateEnum = pgEnum('powerplayStateEnum', enumToPgEnum(PowerplayState))

export const Systems = pgTable(
  'systems',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: citext().notNull(),
    systemAddress: bigint({ mode: 'number' }).notNull().unique(),
    position: cube3().generatedAlwaysAs(
      (): SQL => sql`cube(ARRAY[${Systems.x}, ${Systems.y}, ${Systems.z}])`
    ),
    x: doublePrecision().notNull(),
    y: doublePrecision().notNull(),
    z: doublePrecision().notNull(),
    population: bigint({ mode: 'number' }).default(0).notNull(),
    government: FactionGovernmentEnum(),
    allegiance: AllegianceEnum(),
    economy: EconomyEnum(),
    secondEconomy: EconomyEnum(),
    security: SystemSecurityEnum(),
    controllingFactionId: uuid().references(() => Factions.id, { onDelete: 'set null' }),
    controllingPowerId: uuid().references(() => PowerplayPowers.id, { onDelete: 'set null' }),
    powerplayState: PowerplayStateEnum(),
    powerplayStateControlProgress: doublePrecision(),
    powerplayStateReinforcement: doublePrecision(),
    powerplayStateUndermining: doublePrecision(),
    // Timestamp of the last EDDN message applied to this system's faction data
    factionsObservedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.name),
    index().using('gist', table.position),
    index().on(table.controllingFactionId),
    index().on(table.controllingPowerId),
  ]
)

export const Factions = pgTable('factions', {
  id: uuid().primaryKey().defaultRandom(),
  name: citext().notNull().unique(),
  government: FactionGovernmentEnum().notNull(),
  allegiance: AllegianceEnum().notNull(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
})

export const SystemFactions = pgTable(
  'systemFactions',
  {
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    factionId: uuid()
      .notNull()
      .references(() => Factions.id, {
        onDelete: 'cascade',
      }),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.systemId, table.factionId] })]
)

export const FactionStates = pgTable(
  'factionStates',
  {
    id: uuid().primaryKey().defaultRandom(),
    factionId: uuid()
      .notNull()
      .references(() => Factions.id, { onDelete: 'cascade' }),
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    happiness: FactionHappinessEnum(),
    influence: doublePrecision().notNull(),
    activeStates: FactionStateEnum().array().default([]).notNull(),
    recoveringStates: FactionStateEnum().array().default([]).notNull(),
    pendingStates: FactionStateEnum().array().default([]).notNull(),
    activeStatesRaw: jsonb().default([]).notNull(),
    recoveringStatesRaw: jsonb().default([]).notNull(),
    pendingStatesRaw: jsonb().default([]).notNull(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [index().on(table.systemId), unique().on(table.factionId, table.systemId)]
)

export const FactionStateHistory = pgTable(
  'factionStateHistory',
  {
    id: uuid().primaryKey().defaultRandom(),
    factionId: uuid()
      .notNull()
      .references(() => Factions.id, { onDelete: 'cascade' }),
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    isPresent: boolean().notNull(),
    influence: doublePrecision(),
    happiness: FactionHappinessEnum(),
    activeStates: FactionStateEnum().array(),
    pendingStates: FactionStateEnum().array(),
    recoveringStates: FactionStateEnum().array(),
    activeStatesRaw: jsonb(),
    pendingStatesRaw: jsonb(),
    recoveringStatesRaw: jsonb(),
    // EDDN message timestamp (game time)
    observedAt: timestamp({ withTimezone: true }).notNull(),
    // Ingestion time, used for ordering
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'factionStateHistory_payload_matches_presence',
      sql`(
        ${table.isPresent} AND ${table.influence} IS NOT NULL
        AND ${table.activeStates} IS NOT NULL AND ${table.pendingStates} IS NOT NULL AND ${table.recoveringStates} IS NOT NULL
        AND ${table.activeStatesRaw} IS NOT NULL AND ${table.pendingStatesRaw} IS NOT NULL AND ${table.recoveringStatesRaw} IS NOT NULL
      ) OR (
        NOT ${table.isPresent} AND ${table.influence} IS NULL AND ${table.happiness} IS NULL
        AND ${table.activeStates} IS NULL AND ${table.pendingStates} IS NULL AND ${table.recoveringStates} IS NULL
        AND ${table.activeStatesRaw} IS NULL AND ${table.pendingStatesRaw} IS NULL AND ${table.recoveringStatesRaw} IS NULL
      )`
    ),
    // NULLS FIRST matches the plain DESC that PostGraphile emits, so the index serves the sort
    index().on(table.createdAt.desc().nullsFirst(), table.id.desc().nullsFirst()),
    index().on(table.factionId, table.createdAt.desc().nullsFirst(), table.id.desc().nullsFirst()),
    index().on(table.systemId, table.createdAt.desc().nullsFirst(), table.id.desc().nullsFirst()),
    index().on(
      table.factionId,
      table.systemId,
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst()
    ),
  ]
)

export const FactionConflicts = pgTable(
  'factionConflicts',
  {
    id: uuid().primaryKey().defaultRandom(),
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    factionId: uuid()
      .notNull()
      .references(() => Factions.id, { onDelete: 'cascade' }),
    opponentFactionId: uuid().references(() => Factions.id, {
      onDelete: 'cascade',
    }),
    type: FactionConflictTypeEnum().notNull(),
    status: FactionConflictStatusEnum().notNull(),
    factionWonDays: smallint().notNull().default(0),
    opponentWonDays: smallint().notNull().default(0),
    factionStake: citext(),
    factionStakeStationId: uuid().references(() => Stations.id, {
      onDelete: 'set null',
    }),
    opponentStake: citext(),
    opponentStakeStationId: uuid().references(() => Stations.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.factionId, table.systemId, table.opponentFactionId),
    index().on(table.factionStakeStationId),
    index().on(table.opponentStakeStationId),
  ]
)

export const Stations = pgTable(
  'stations',
  {
    id: uuid().primaryKey().defaultRandom(),
    // System names are not unique
    // https://www.edsm.net/en/systems/duplicates
    name: citext().notNull(),
    marketId: bigint({ mode: 'number' }).unique(),
    stationType: StationTypeEnum(),
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    controllingFactionId: uuid()
      .notNull()
      .references(() => Factions.id, {
        onDelete: 'set null',
      }),
    distanceFromStar: doublePrecision().notNull(),
    allegiance: AllegianceEnum(),
    government: FactionGovernmentEnum(),
    economy: EconomyEnum(),
    economies: jsonb().default([]).notNull(),
    services: jsonb().default([]).notNull(),
    servicesV2: StationServiceEnum().array().default([]).notNull(),
    landingPadsSmall: smallint().notNull().default(0),
    landingPadsMedium: smallint().notNull().default(0),
    landingPadsLarge: smallint().notNull().default(0),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.name),
    index().on(table.controllingFactionId),
    index().using('gin', table.servicesV2),
    unique().on(table.systemId, table.name),
  ]
)

export const PowerplayPowers = pgTable('powerplayPowers', {
  id: uuid().primaryKey().defaultRandom(),
  name: citext().notNull().unique(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
})

export const SystemPowerplayPowers = pgTable(
  'systemPowerplayPowers',
  {
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    powerId: uuid()
      .notNull()
      .references(() => PowerplayPowers.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.systemId, table.powerId] })]
)

export const PowerplayConflicts = pgTable(
  'powerplayConflicts',
  {
    id: uuid().primaryKey().defaultRandom(),
    systemId: uuid()
      .notNull()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    powerId: uuid()
      .notNull()
      .references(() => PowerplayPowers.id, { onDelete: 'cascade' }),
    conflictProgress: doublePrecision().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [unique().on(table.systemId, table.powerId)]
)

export const ApiKeys = pgTable('apiKeys', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  publicId: text().notNull().unique(),
  secretHash: text().notNull(),
  isActive: boolean().notNull().default(true),
  rpmLimit: integer().notNull().default(60),
  maxSseConnections: integer().notNull().default(3),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
})

export const SystemFactionControlThreats = pgTable(
  'systemFactionControlThreats',
  {
    systemId: uuid()
      .primaryKey()
      .references(() => Systems.id, { onDelete: 'cascade' }),
    factionId: uuid().references(() => Factions.id, { onDelete: 'set null' }),
    challengerFactionId: uuid().references(() => Factions.id, { onDelete: 'set null' }),
    gap: doublePrecision(),
    isThreatened: boolean().notNull().default(false),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [index().on(table.factionId), index().on(table.challengerFactionId)]
)

export const GalaxyTicks = pgTable('galaxyTicks', {
  id: uuid().primaryKey().defaultRandom(),
  startedAt: timestamp({ withTimezone: true }).notNull().unique(),
  detectedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
})

export const EventOutbox = pgTable(
  'eventOutbox',
  {
    id: uuid().primaryKey().defaultRandom(),
    eventType: text().notNull(),
    aggregateId: uuid(),
    payload: jsonb().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.createdAt),
    index().on(table.eventType),
    index().on(table.aggregateId),
  ]
)
