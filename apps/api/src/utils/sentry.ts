import './environment.js'
import * as Sentry from '@sentry/node'
import { initializeSentry } from '@elitehub/runtime-config'
import { env } from '../env.js'

initializeSentry({
  serviceName: 'api',
  dsn: env.SENTRY_DSN_API,
  release: env.SENTRY_RELEASE,
  integrations: [Sentry.koaIntegration(), Sentry.postgresIntegration()],
  // SSE connections are long-lived and skew latency, and healthchecks and unknown paths carry no
  // useful performance data. `ignoreIncomingRequests` would not drop the child spans.
  ignoreSpans: [{ op: 'http.server', attributes: { 'url.path': /^(?!\/graphql$)/ } }],
})
