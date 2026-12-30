import { jsonPgSmartTags } from 'postgraphile/utils'

const smartTagsConfig: Parameters<typeof jsonPgSmartTags>[0] = {
  version: 1,
  config: {
    class: {
      __drizzle_migrations__: {
        tags: {
          // Disable everything for the __drizzle_migrations__ table
          behavior: '-*',
        },
      },
      systemPowerplayPowers: {
        tags: {
          // Disable direct queries to the systemPowerplayPowers table
          behavior: '-query:resource:single -query:resource:connection -resource:select',
        },
      },
      apiKeys: {
        tags: {
          // Disable everything for the apiKeys table
          behavior: '-*',
        },
      },
      eventOutbox: {
        tags: {
          // Disable everything for the internal event outbox table
          behavior: '-*',
        },
      },
      systemFactionControlThreats: {
        tags: {
          // Disable everything for the internal system faction control threats table
          behavior: '-*',
        },
      },
      factionStates: {
        tags: {
          ref: [
            'factionFilter via:("factionId")->factions(id) singular behavior:"filterable -singularRelation:resource:single"',
            'systemFilter via:("systemId")->systems(id) singular behavior:"filterable -singularRelation:resource:single"',
          ],
        },
      },
      factionStateHistory: {
        tags: {
          // Virtual, because history rows must outlive the factionStates row they describe
          foreignKey: [
            '("factionId", "systemId") references "factionStates" ("factionId", "systemId")',
            '@foreignFieldName factionStateHistories',
            '@behavior -singularRelation:resource:single',
          ].join('|'),
        },
      },
    },
    attribute: {
      'systems.factionsObservedAt': {
        tags: {
          // Internal stale-message guard for the EDDN worker
          behavior: '-*',
        },
      },
      'systems.government': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'systems.allegiance': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'systems.economy': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'systems.security': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'factions.government': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'factions.allegiance': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'stations.government': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'stations.distanceFromStar': {
        tags: {
          behavior: '+orderBy',
        },
      },
      'stations.allegiance': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'stations.economy': {
        tags: {
          behavior: '+filterBy',
        },
      },
      'factionStates.influence': {
        tags: {
          behavior: '+orderBy',
        },
      },
      'factionStates.updatedAt': {
        tags: {
          behavior: '+orderBy',
        },
      },
      'factionStateHistory.createdAt': {
        tags: {
          behavior: 'filterType:range',
        },
      },
      'factionConflicts.updatedAt': {
        tags: {
          behavior: '+orderBy',
        },
      },
      'galaxyTicks.startedAt': {
        tags: {
          behavior: 'filterType:range',
        },
      },
    },
    constraint: {
      'galaxyTicks.galaxyTicks_startedAt_unique': {
        tags: {
          behavior: '-query:resource:single',
        },
      },
    },
    procedure: {
      refresh_system_faction_control_threat: {
        tags: {
          // Disable GraphQL exposure for the internal control threat refresh routine
          behavior: '-*',
        },
      },
      emit_faction_conflict_lifecycle_event: {
        tags: {
          // Disable GraphQL exposure for the internal conflict lifecycle emitter
          behavior: '-*',
        },
      },
      emit_faction_state_lifecycle_events: {
        tags: {
          // Disable GraphQL exposure for the internal state lifecycle emitter
          behavior: '-*',
        },
      },
      system_distance: {
        tags: {
          fieldName: 'distance',
        },
      },
    },
  },
} as const

export const SmartTagsPlugin = jsonPgSmartTags(smartTagsConfig)
