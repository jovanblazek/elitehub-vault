import * as Sentry from '@sentry/node'
import { env } from './environment.js'

type InitializeSentryOptions = {
  serviceName: string
  dsn: string | undefined
  release?: string
  integrations?: NonNullable<Parameters<typeof Sentry.init>[0]>['integrations']
}

export const initializeSentry = ({
  serviceName,
  dsn,
  release,
  integrations = [],
}: InitializeSentryOptions) => {
  const isProduction = env.NODE_ENV === 'production'

  if (Sentry.getClient()) {
    return
  }

  Sentry.init({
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
      // Do not sample SSE requests, because of long running connections they skew the latency metrics.
      if (attributes['url.path'] === '/realtime/sse') {
        return 0
      }

      if (!isProduction) {
        if (attributes['sentry.op'] === 'queue.process') {
          return 0.03
        }
        return inheritOrSampleWith(1)
      }

      if (attributes['sentry.op'] === 'queue.process') {
        return 0.03
      }
      // BullMQ polls Redis outside of any job, and each call would become a trace of its own.
      if (attributes['db.system.name'] === 'redis') {
        return 0
      }
      return inheritOrSampleWith(0.2)
    },
    integrations,
    // The OTel plugin in the API creates its spans through `@opentelemetry/api`.
    enableOpenTelemetrySetup: true,
    beforeSend(event) {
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
}
