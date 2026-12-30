import { pgSelect, sql, TYPES } from 'postgraphile/@dataplan/pg'
import { connection } from 'postgraphile/grafast'
import { extendSchema, gql } from 'postgraphile/utils'
import { REFERENCE_ARGS_RULE, referencePositionSql } from '../utils/referencePosition.js'

export const StationsByDistancePlugin = extendSchema((build) => {
  const stationsResource = build.pgResources.stations

  if (!stationsResource) {
    throw new Error("Missing pg resource 'stations'.")
  }

  const stationConnectionTypeName = build.inflection.tableConnectionType(stationsResource.codec)

  return {
    typeDefs: gql`
      extend type Query {
        """
        ${REFERENCE_ARGS_RULE}
        """
        stationsByDistance(
          referenceSystemId: UUID
          referencePosition: PositionInput
        ): ${stationConnectionTypeName}
      }
    `,
    objects: {
      Query: {
        plans: {
          stationsByDistance: {
            scope: {
              isPgFieldConnection: true,
              pgFieldResource: stationsResource,
            },
            plan($root, args) {
              const $stations = pgSelect({
                resource: stationsResource,
                identifiers: [],
                from: {
                  callback: ($select) => {
                    const referencePosition = referencePositionSql($select, args)

                    return sql`(
                      select
                        station.*,
                        nearby_system.position <-> ${referencePosition} as __distance
                      from public.systems as nearby_system
                      join public.stations as station
                        on station."systemId" = nearby_system.id
                      where ${referencePosition} is not null
                    )`
                  },
                },
                name: 'stations_by_distance',
              })

              $stations.orderBy((innerSql) => ({
                fragment: innerSql`${$stations.alias}.__distance`,
                codec: TYPES.float,
                direction: 'ASC',
                nullable: false,
              }))

              return connection($stations)
            },
          },
        },
      },
    },
  }
})
