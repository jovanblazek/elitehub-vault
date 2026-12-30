import { pgSelect, sql, TYPES } from 'postgraphile/@dataplan/pg'
import { connection } from 'postgraphile/grafast'
import { extendSchema, gql } from 'postgraphile/utils'
import { REFERENCE_ARGS_RULE, referencePositionSql } from '../utils/referencePosition.js'

export const SystemsByDistancePlugin = extendSchema((build) => {
  const systemsResource = build.pgResources.systems

  if (!systemsResource) {
    throw new Error("Missing pg resource 'systems'.")
  }

  const systemConnectionTypeName = build.inflection.tableConnectionType(systemsResource.codec)

  return {
    typeDefs: gql`
      extend type Query {
        """
        ${REFERENCE_ARGS_RULE}
        """
        systemsByDistance(
          referenceSystemId: UUID
          referencePosition: PositionInput
        ): ${systemConnectionTypeName}
      }
    `,
    objects: {
      Query: {
        plans: {
          systemsByDistance: {
            scope: {
              isPgFieldConnection: true,
              pgFieldResource: systemsResource,
            },
            plan($root, args) {
              const $systems = pgSelect({
                resource: systemsResource,
                identifiers: [],
                name: 'systems_by_distance',
              })
              const referencePosition = referencePositionSql($systems, args)

              $systems.where(sql`${referencePosition} is not null`)
              $systems.orderBy({
                attribute: 'position',
                callback: (attributeExpression) => [
                  sql`(${attributeExpression} <-> ${referencePosition})`,
                  TYPES.float,
                  false,
                ],
                direction: 'ASC',
              })

              return connection($systems)
            },
          },
        },
      },
    },
  }
})
