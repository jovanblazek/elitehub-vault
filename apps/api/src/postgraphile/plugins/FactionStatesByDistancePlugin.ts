import { pgSelect, sql, TYPES } from 'postgraphile/@dataplan/pg'
import { connection } from 'postgraphile/grafast'
import { extendSchema, gql } from 'postgraphile/utils'
import { REFERENCE_ARGS_RULE, referencePositionSql } from '../utils/referencePosition.js'

export const FactionStatesByDistancePlugin = extendSchema((build) => {
  const factionStatesResource = build.pgResources.factionStates

  if (!factionStatesResource) {
    throw new Error("Missing pg resource 'factionStates'.")
  }

  const factionStateConnectionTypeName = build.inflection.tableConnectionType(
    factionStatesResource.codec
  )

  return {
    typeDefs: gql`
      extend type Query {
        """
        ${REFERENCE_ARGS_RULE}
        """
        factionStatesByDistance(
          referenceSystemId: UUID
          referencePosition: PositionInput
        ): ${factionStateConnectionTypeName}
      }
    `,
    objects: {
      Query: {
        plans: {
          factionStatesByDistance: {
            scope: {
              isPgFieldConnection: true,
              pgFieldResource: factionStatesResource,
            },
            plan($root, args) {
              const $factionStates = pgSelect({
                resource: factionStatesResource,
                identifiers: [],
                from: {
                  callback: ($select) => {
                    const referencePosition = referencePositionSql($select, args)

                    return sql`(
                      select
                        faction_state.*,
                        nearby_system.position <-> ${referencePosition} as __distance
                      from public.systems as nearby_system
                      join lateral (
                        select fs.*
                        from public."factionStates" as fs
                        where fs."systemId" = nearby_system.id
                      ) as faction_state
                        on true
                      where ${referencePosition} is not null
                    )`
                  },
                },
                name: 'faction_states_by_distance',
              })

              $factionStates.orderBy((innerSql) => ({
                fragment: innerSql`${$factionStates.alias}.__distance`,
                codec: TYPES.float,
                direction: 'ASC',
                nullable: false,
              }))

              return connection($factionStates)
            },
          },
        },
      },
    },
  }
})
