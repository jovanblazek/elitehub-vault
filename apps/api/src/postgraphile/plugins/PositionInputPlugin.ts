import { extendSchema, gql } from 'postgraphile/utils'

export const PositionInputPlugin = extendSchema({
  typeDefs: gql`
    """
    Galactic coordinates in light years, with Sol at the origin.
    """
    input PositionInput {
      x: Float!
      y: Float!
      z: Float!
    }
  `,
})
