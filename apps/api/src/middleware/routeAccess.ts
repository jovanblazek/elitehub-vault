import * as Sentry from '@sentry/node'
import type { Middleware } from 'koa'
import { healthcheckRoute } from './routes/healthcheck.js'
import { graphqlRoute } from './routes/graphql.js'
import { sseRoute } from './routes/sse.js'

const ROUTES = new Map<string, Middleware>([
  ['/healthcheck', healthcheckRoute],
  ['/graphql', graphqlRoute],
  ['/realtime/sse', sseRoute],
])

// Sentry learns the route only from routers it knows. Without one, it names every request by its method alone.
const nameRequestTrace = (method: string, route: string) => {
  const activeSpan = Sentry.getActiveSpan()
  if (!activeSpan) {
    return
  }

  const requestSpan = Sentry.getRootSpan(activeSpan)
  Sentry.updateSpanName(requestSpan, `${method} ${route}`)
  requestSpan.setAttribute('http.route', route)
}

/**
 * Dispatch route-specific access rules.
 */
export const routeAccessMiddleware: Middleware = async (ctx, next) => {
  const route = ROUTES.get(ctx.path)
  if (!route) {
    await next()
    return
  }

  nameRequestTrace(ctx.method, ctx.path)
  await route(ctx, next)
}
