const HISTORY_RESOURCE_NAME = 'factionStateHistory'
const DEFAULT_ORDER = ['CREATED_AT_DESC', 'ID_DESC'] as const

export const FactionStateHistoryDefaultOrderPlugin: GraphileConfig.Plugin = {
  name: 'FactionStateHistoryDefaultOrderPlugin',
  version: '1.0.0',
  after: ['PgConnectionArgOrderByDefaultValuePlugin'],
  schema: {
    hooks: {
      GraphQLObjectType_fields_field_args_arg(arg, build, context) {
        const { argName, isPgFieldConnection, pgFieldResource } = context.scope
        if (
          argName !== 'orderBy' ||
          !isPgFieldConnection ||
          pgFieldResource?.name !== HISTORY_RESOURCE_NAME
        ) {
          return arg
        }

        const orderByType = build.getTypeByName(
          build.inflection.orderByType(build.inflection.tableType(pgFieldResource.codec))
        )
        if (!build.graphql.isEnumType(orderByType)) {
          throw new Error(`Missing orderBy enum for '${HISTORY_RESOURCE_NAME}'.`)
        }

        const defaultValue = DEFAULT_ORDER.map((name) => {
          const enumValue = orderByType.getValue(name)
          if (!enumValue) {
            throw new Error(`Missing orderBy value '${name}' for '${HISTORY_RESOURCE_NAME}'.`)
          }
          return enumValue.value
        })

        // build.extend refuses to replace the defaultValue set by PostGraphile
        return { ...arg, defaultValue }
      },
    },
  },
}
