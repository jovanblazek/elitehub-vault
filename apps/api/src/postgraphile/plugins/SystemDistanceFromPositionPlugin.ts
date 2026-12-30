import type { PgSelectSingleStep } from 'postgraphile/@dataplan/pg'
import { lambda, type FieldArgs, type Step } from 'postgraphile/grafast'
import { extendSchema, gql } from 'postgraphile/utils'
import { assertFinitePosition, type Position } from '../utils/referencePosition.js'

export const SystemDistanceFromPositionPlugin = extendSchema((build) => {
  const systemsResource = build.pgResources.systems

  if (!systemsResource) {
    throw new Error("Missing pg resource 'systems'.")
  }

  const systemTypeName = build.inflection.tableType(systemsResource.codec)

  return {
    typeDefs: gql`
      extend type ${systemTypeName} {
        """
        Distance in light years from the given position.
        """
        distanceFromPosition(position: PositionInput!): Float!
      }
    `,
    objects: {
      [systemTypeName]: {
        plans: {
          distanceFromPosition($system: PgSelectSingleStep, args: FieldArgs) {
            return lambda(
              [
                $system.get('x') as Step<number>,
                $system.get('y') as Step<number>,
                $system.get('z') as Step<number>,
                args.getRaw('position') as Step<Position>,
              ] as const,
              ([x, y, z, position]) => {
                assertFinitePosition(position)
                return Math.hypot(x - position.x, y - position.y, z - position.z)
              },
              true
            )
          },
        },
      },
    },
  }
})
