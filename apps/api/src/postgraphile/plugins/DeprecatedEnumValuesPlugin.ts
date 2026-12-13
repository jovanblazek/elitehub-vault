import type { PgCodec } from 'postgraphile/@dataplan/pg'

// Keyed by Postgres enum codec name, then by raw enum value
const deprecatedEnumValues: Record<string, Record<string, string>> = {
  stationServiceEnum: {
    facilitator: 'No longer reported by the game. Stored values will be removed.',
  },
}

export const DeprecatedEnumValuesPlugin: GraphileConfig.Plugin = {
  name: 'DeprecatedEnumValuesPlugin',
  version: '1.0.0',
  schema: {
    hooks: {
      GraphQLEnumType_values_value(value, build, context) {
        for (const [codecName, reasons] of Object.entries(deprecatedEnumValues)) {
          const codec = build.input.pgRegistry.pgCodecs[codecName] as PgCodec | undefined

          if (!codec || build.getGraphQLTypeNameByPgCodec(codec, 'output') !== context.Self.name) {
            continue
          }

          const reason = reasons[String(value.value)]

          if (reason) {
            return { ...value, deprecationReason: reason }
          }
        }

        return value
      },
    },
  },
}
