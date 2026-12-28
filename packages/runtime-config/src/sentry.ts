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
    },
    tracesSampler: ({ attributes, inheritOrSampleWith }) => {
      const normalizedRequest = attributes.normalizedRequest as
        { method?: string; url?: string } | undefined

      // Do not sample SSE requests, because of long running connections they skew the latency metrics.
      if (
        normalizedRequest?.method === 'GET' &&
        normalizedRequest.url?.startsWith('/realtime/sse')
      ) {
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
      return inheritOrSampleWith(0.2)
    },
    integrations,
    // The OTel plugin in the API creates its spans through `@opentelemetry/api`.
    enableOpenTelemetrySetup: true,
    // Streamed spans would lose the `service` and GraphQL operation tags.
    traceLifecycle: 'static',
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
