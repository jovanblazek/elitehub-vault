import { addPgTableCondition } from 'postgraphile/utils'
import { listOfCodec, sql, sqlValueWithCodec, TYPES } from 'postgraphile/@dataplan/pg'

const UUID_LIST_CODEC = listOfCodec(TYPES.uuid)

export const FactionConflictInvolvesFactionsConditionPlugin = addPgTableCondition(
  { schemaName: 'public', tableName: 'factionConflicts' },
  'involvesFactionIds',
  (build) => {
    const uuidType = build.getGraphQLTypeByPgCodec(TYPES.uuid, 'input')

    if (!uuidType || !build.graphql.isScalarType(uuidType)) {
      throw new Error('Missing GraphQL input type for uuid.')
    }

    return {
      description:
        'Matches conflicts that involve every provided faction, on either side. Pass two IDs to find the conflicts between them in any order, or one ID to find all conflicts of that faction.',
      type: new build.graphql.GraphQLList(new build.graphql.GraphQLNonNull(uuidType)),
      apply(condition, factionIds: readonly string[] | null | undefined) {
        if (factionIds == null) {
          return
        }

        const sides = sql`array[${condition.alias}.${sql.identifier('factionId')}, ${condition.alias}.${sql.identifier('opponentFactionId')}]`

        condition.where(sql`${sides} @> ${sqlValueWithCodec(factionIds, UUID_LIST_CODEC)}`)
      },
    }
  }
)
