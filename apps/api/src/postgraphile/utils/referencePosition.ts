import { sql, TYPES, type PgSelectStep } from 'postgraphile/@dataplan/pg'
import { access, lambda, SafeError, type FieldArgs } from 'postgraphile/grafast'

export type Position = { x: number; y: number; z: number }

type PlaceholderTarget = Pick<PgSelectStep, 'placeholder'>

export const REFERENCE_ARGS_RULE =
  'Provide exactly one of `referenceSystemId` and `referencePosition`.'

export const assertFinitePosition = ({ x, y, z }: Position) => {
  // GraphQL accepts an inline literal such as 1e400 and parses it as Infinity
  if (!Number.isFinite(Math.hypot(x, y, z))) {
    throw new SafeError('Position coordinates must be finite numbers.', { code: '400' })
  }
}

const parseReferenceArgs = ([systemId, position]: readonly [
  string | null | undefined,
  Position | null | undefined,
]) => {
  if ((systemId == null) === (position == null)) {
    throw new SafeError(REFERENCE_ARGS_RULE, { code: '400' })
  }

  if (position == null) {
    return { systemId, cubeText: null }
  }

  assertFinitePosition(position)
  return { systemId: null, cubeText: `(${position.x},${position.y},${position.z})` }
}

/** Null when the reference system does not exist, so callers must filter that out. */
export const referencePositionSql = ($target: PlaceholderTarget, args: FieldArgs) => {
  const $reference = lambda(
    [args.getRaw('referenceSystemId'), args.getRaw('referencePosition')] as const,
    parseReferenceArgs,
    true
  )
  const systemId = $target.placeholder(access($reference, 'systemId'), TYPES.uuid)
  const cubeText = $target.placeholder(access($reference, 'cubeText'), TYPES.text)

  return sql`coalesce(${cubeText}::public.cube, (
    select reference_system.position
    from public.systems as reference_system
    where reference_system.id = ${systemId}
  ))`
}
