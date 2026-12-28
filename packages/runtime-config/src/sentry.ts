import * as Sentry from '@sentry/node'
import { env } from './environment.js'

type InitializeSentryOptions = Pick<Sentry.NodeOptions, 'integrations' | 'ignoreSpans'> & {
  serviceName: string
  dsn: string | undefined
  release?: string
}

const HOUR_MS = 60 * 60 * 1000
const MAX_ERRORS_PER_HOUR = 60
const MAX_WARNINGS_PER_HOUR = 30
const MAX_TRACES_PER_HOUR = 1000

// Public input (API requests, EDDN uploads) can trigger Sentry events in bulk, and events dropped
// in the SDK do not count toward the Sentry quota.
class HourlyEventCap {
  private readonly maxEventsPerHour: number
  private windowStart = 0
  private eventCount = 0

  constructor(maxEventsPerHour: number) {
    this.maxEventsPerHour = maxEventsPerHour
  }

  isReached(now: number) {
    return !this.isWindowOver(now) && this.eventCount >= this.maxEventsPerHour
  }

  record(now: number) {
    if (this.isWindowOver(now)) {
      this.windowStart = now
      this.eventCount = 0
    }
    this.eventCount += 1
  }

  private isWindowOver(now: number) {
    return now - this.windowStart >= HOUR_MS
  }
}

const NON_ERROR_LEVELS = new Set<Sentry.SeverityLevel>(['warning', 'info', 'log', 'debug'])

export const initializeSentry = ({
  serviceName,
  dsn,
  release,
  integrations = [],
  ignoreSpans = [],
}: InitializeSentryOptions) => {
  const isProduction = env.NODE_ENV === 'production'

  if (Sentry.getClient()) {
    return
  }

  const errorCap = new HourlyEventCap(MAX_ERRORS_PER_HOUR)
  // Warnings have their own cap, so a flood of warnings cannot hide real errors.
  const warningCap = new HourlyEventCap(MAX_WARNINGS_PER_HOUR)
  const traceCap = new HourlyEventCap(MAX_TRACES_PER_HOUR)

  const client = Sentry.init({
    enabled: isProduction,
    dsn,
    release,
    environment: env.NODE_ENV,
    serverName: serviceName,
    initialScope: {
      tags: {
        service: serviceName,
      },
      // Tags only reach errors, spans carry attributes.
      attributes: {
        service: serviceName,
      },
    },
    tracesSampler: ({ attributes, inheritOrSampleWith }) => {
      if (traceCap.isReached(Date.now())) {
        return 0
      }

      if (attributes['sentry.op'] === 'queue.process') {
        return 0.03
      }
      return inheritOrSampleWith(isProduction ? 0.2 : 1)
    },
    integrations,
    ignoreSpans,
    // The OTel plugin in the API creates its spans through `@opentelemetry/api`.
    enableOpenTelemetrySetup: true,
    beforeSend(event) {
      const now = Date.now()
      const cap = event.level && NON_ERROR_LEVELS.has(event.level) ? warningCap : errorCap
      if (cap.isReached(now)) {
        return null
      }
      cap.record(now)

      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.map((breadcrumb) => {
          if (breadcrumb.data?.['x-api-key']) {
            breadcrumb.data['x-api-key'] = '[REDACTED]'
          }
          return breadcrumb
        })
      }

      if (event.request?.headers && event.request.headers['x-api-key']) {
        event.request.headers['x-api-key'] = '[REDACTED]'
      }

      return event
    },
    ignoreErrors: ['rate_limit_exceeded', 'ZodError'],
  })

  // The sampler only returns a rate, so the outcome is first known when the root span starts.
  client?.on('spanStart', (span) => {
    if (span.isRecording() && Sentry.getRootSpan(span) === span) {
      traceCap.record(Date.now())
    }
  })
}
