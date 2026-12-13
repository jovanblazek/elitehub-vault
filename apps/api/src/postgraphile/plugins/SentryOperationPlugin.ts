import * as Sentry from '@sentry/node'
import { isApiKeyConsumer } from '../../auth/apiConsumer.js'
import { getApiConsumerFromRequestContext } from '../requestContext.js'

/**
 * Attaches the GraphQL operation and the API key that sent it to the Sentry trace and to any
 * error captured during the request. It runs before validation, so rejected documents are
 * recorded too.
 */
export const SentryOperationPlugin: GraphileConfig.Plugin = {
  name: 'SentryOperationPlugin',
  grafserv: {
    middleware: {
      processGraphQLRequestBody(next, event) {
        const { query, operationName, variableValues } = event.body
        const consumer = getApiConsumerFromRequestContext(event.request?.requestContext ?? {})

        const operation = {
          name: typeof operationName === 'string' ? operationName : 'anonymous',
          document: typeof query === 'string' ? query : undefined,
          variables: variableValues == null ? undefined : JSON.stringify(variableValues),
        }
        const apiKey = isApiKeyConsumer(consumer)
          ? { id: consumer.apiKeyId, name: consumer.keyName }
          : undefined

        const activeSpan = Sentry.getActiveSpan()
        if (activeSpan) {
          Sentry.getRootSpan(activeSpan).setAttributes({
            'graphql.operation.name': operation.name,
            'graphql.document': operation.document,
            'graphql.variables': operation.variables,
            'api_key.id': apiKey?.id ?? 'anonymous',
            'api_key.name': apiKey?.name ?? 'anonymous',
          })
        }

        const scope = Sentry.getIsolationScope()
        scope.setTag('graphql.operation', operation.name)
        scope.setContext('graphql_operation', operation)
        if (apiKey) {
          scope.setUser({ id: apiKey.id, username: apiKey.name })
        }

        return next()
      },
    },
  },
}
