const RESOURCE_NAME = 'factionConflicts'
const STORED_SIDE_LOOKUP_FIELD = 'factionConflictByFactionIdAndSystemIdAndOpponentFactionId'

// Not deprecated, because standard introspection would drop these filters from generated client types
const STORED_SIDE_FILTER_NOTES: Record<string, string> = {
  factionId:
    'Only matches the side stored as `factionId`. Use `involvesFactionIds` to match either side.',
  opponentFactionId:
    'Only matches the side stored as `opponentFactionId`. Use `involvesFactionIds` to match either side.',
}

export const FactionConflictStoredSidePlugin: GraphileConfig.Plugin = {
  name: 'FactionConflictStoredSidePlugin',
  version: '1.0.0',
  schema: {
    hooks: {
      GraphQLObjectType_fields_field(field, _build, context) {
        const { fieldName, isPgRowByUniqueConstraintField } = context.scope

        if (!isPgRowByUniqueConstraintField || fieldName !== STORED_SIDE_LOOKUP_FIELD) {
          return field
        }

        return {
          ...field,
          deprecationReason:
            'Returns null when the factions are not in the stored order. Use `factionConflicts` with the `systemId` and `involvesFactionIds` conditions.',
        }
      },
      GraphQLInputObjectType_fields_field(field, _build, context) {
        const { fieldName, isPgConnectionConditionInputField, pgCodec } = context.scope
        const note = STORED_SIDE_FILTER_NOTES[fieldName]

        if (!isPgConnectionConditionInputField || pgCodec?.name !== RESOURCE_NAME || !note) {
          return field
        }

        return { ...field, description: [field.description, note].filter(Boolean).join(' ') }
      },
    },
  },
}
