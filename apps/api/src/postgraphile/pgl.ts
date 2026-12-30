import { UTC_SESSION_OPTIONS } from '@elitehub/db'
import { postgraphile } from 'postgraphile'
import { makePgService } from 'postgraphile/adaptors/pg'
import { PostGraphileAmberPreset } from 'postgraphile/presets/amber'
import { PgSimplifyInflectionPreset } from '@graphile/simplify-inflection'
import { ReasonableLimitsPlugin } from '@haathie/postgraphile-reasonable-limits'
import { TargetedConditionsPlugin } from '@haathie/postgraphile-targeted-conditions'
import { ArmorPlugin } from './plugins/ArmorPlugin.js'
import { TokenLimitPlugin } from './plugins/TokenLimitPlugin.js'
import { SentryOperationPlugin } from './plugins/SentryOperationPlugin.js'
import { SmartTagsPlugin } from './plugins/SmartTagsPlugin.js'
import { DeprecatedEnumValuesPlugin } from './plugins/DeprecatedEnumValuesPlugin.js'
import { PgCubePlugin } from './plugins/PgCubePlugin.js'
import { IdToNodeIdPlugin } from './plugins/IdToNodeIdPlugin.js'
import { FactionsByDistancePlugin } from './plugins/FactionsByDistancePlugin.js'
import { FactionStatesByDistancePlugin } from './plugins/FactionStatesByDistancePlugin.js'
import { FactionStateConditionPlugins } from './plugins/FactionStateConditionsPlugin.js'
import { FactionConflictInvolvesFactionsConditionPlugin } from './plugins/FactionConflictInvolvesFactionsConditionPlugin.js'
import { FactionConflictStoredSidePlugin } from './plugins/FactionConflictStoredSidePlugin.js'
import { FactionStateHistoryDefaultOrderPlugin } from './plugins/FactionStateHistoryDefaultOrderPlugin.js'
import { StationMaxDistanceFromStarConditionPlugin } from './plugins/StationMaxDistanceFromStarConditionPlugin.js'
import { StationMinLandingPadSizeConditionPlugin } from './plugins/StationMinLandingPadSizeConditionPlugin.js'
import { StationServicesConditionPlugin } from './plugins/StationServicesConditionPlugin.js'
import { StationTypeConditionPlugin } from './plugins/StationTypeConditionPlugin.js'
import {
  SystemMaxPopulationConditionPlugin,
  SystemMinPopulationConditionPlugin,
} from './plugins/SystemPopulationConditionPlugin.js'
import { SystemPowerplayStateConditionPlugin } from './plugins/SystemPowerplayStateConditionPlugin.js'
import { SystemsFactionStatesFilterRefPlugin } from './plugins/SystemsFactionStatesFilterRefPlugin.js'
import { PositionInputPlugin } from './plugins/PositionInputPlugin.js'
import { StationsByDistancePlugin } from './plugins/StationsByDistancePlugin.js'
import { SystemDistanceFromPositionPlugin } from './plugins/SystemDistanceFromPositionPlugin.js'
import { SystemsByDistancePlugin } from './plugins/SystemsByDistancePlugin.js'
import * as Sentry from '@sentry/node'
import { defaultMaskError } from 'postgraphile/grafserv'
import { OTELPlugin } from '@haathie/postgraphile-otel'
import { env } from '../env.js'
import { getApiConsumerFromRequestContext } from './requestContext.js'

const IS_DEVELOPMENT = env.NODE_ENV === 'development'
const EXECUTION_TIMEOUT_MS = 10_000
export const MAX_REQUEST_LENGTH = 16_384

const PGL_Preset: GraphileConfig.Preset = {
  extends: [PostGraphileAmberPreset, PgSimplifyInflectionPreset],
  plugins: [
    OTELPlugin,
    SentryOperationPlugin,
    TokenLimitPlugin,
    ArmorPlugin,
    PgCubePlugin,
    IdToNodeIdPlugin,
    SmartTagsPlugin,
    DeprecatedEnumValuesPlugin,
    SystemsFactionStatesFilterRefPlugin,
    TargetedConditionsPlugin,
    PositionInputPlugin,
    SystemDistanceFromPositionPlugin,
    FactionsByDistancePlugin,
    FactionStatesByDistancePlugin,
    ...FactionStateConditionPlugins,
    FactionStateHistoryDefaultOrderPlugin,
    FactionConflictInvolvesFactionsConditionPlugin,
    FactionConflictStoredSidePlugin,
    StationMaxDistanceFromStarConditionPlugin,
    StationMinLandingPadSizeConditionPlugin,
    StationServicesConditionPlugin,
    StationTypeConditionPlugin,
    SystemMinPopulationConditionPlugin,
    SystemMaxPopulationConditionPlugin,
    SystemPowerplayStateConditionPlugin,
    StationsByDistancePlugin,
    SystemsByDistancePlugin,
    ReasonableLimitsPlugin,
  ],
  pgServices: [
    makePgService({
      connectionString: env.POSTGRES_CONNECTION_STRING,
      poolConfig: {
        options: UTC_SESSION_OPTIONS,
        // Grafast's execution timeout cannot cancel a running query
        statement_timeout: EXECUTION_TIMEOUT_MS,
      },
      schemas: ['public'],
    }),
  ],
  grafast: {
    explain: IS_DEVELOPMENT,
    timeouts: {
      /** Planning timeout in ms */
      planning: 500,
      /** Execution timeout in ms */
      execution: EXECUTION_TIMEOUT_MS,
    },
    context(requestContext, args) {
      return {
        ...args.contextValue,
        apiConsumer: getApiConsumerFromRequestContext(requestContext),
      }
    },
  },
  grafserv: {
    maxRequestLength: MAX_REQUEST_LENGTH,
    maskError(error) {
      Sentry.withScope((scope) => {
        scope.setContext('graphql_error', {
          path: error.path?.join('.'),
          message: error.message,
          locations: error.locations,
          extensions: error.extensions,
        })

        scope.setTag('component', 'graphql')
        scope.setTag('error_type', (error.extensions.code as string) || 'UNKNOWN')

        const originalError = error.originalError || error

        // Only capture server errors (5xx), not client errors (4xx)
        const errorCode = error.extensions.code as string | undefined
        const isServerError = !errorCode || !errorCode.startsWith('4')

        if (isServerError) {
          Sentry.captureException(originalError, {
            fingerprint: ['graphql', error.path?.join('.') || 'unknown', error.message],
          })
        } else {
          // Log client errors as breadcrumbs for context
          Sentry.addBreadcrumb({
            category: 'graphql',
            message: error.message,
            level: 'warning',
            data: {
              path: error.path?.join('.'),
            },
          })
        }
      })
      return defaultMaskError(error)
    },
  },
  schema: {
    defaultBehavior: '-insert -update -delete',
  },
}

export const pgl = postgraphile(PGL_Preset)
