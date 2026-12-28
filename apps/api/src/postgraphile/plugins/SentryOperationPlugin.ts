import { hash } from 'node:crypto'
import * as Sentry from '@sentry/node'
import { Lexer, Source, TokenKind } from 'postgraphile/graphql'
import { isApiKeyConsumer } from '../../auth/apiConsumer.js'
import { getApiConsumerFromRequestContext } from '../requestContext.js'

// Hashing tokens instead of raw text lets reformatted copies of one unnamed operation group
// together.
function hashDocument(document: string) {
  const lexer = new Lexer(new Source(document))
  const tokens: string[] = []
  try {
    for (let token = lexer.advance(); token.kind !== TokenKind.EOF; token = lexer.advance()) {
      tokens.push(token.kind, token.value)
    }
  } catch {
    return undefined
  }
  return hash('sha1', tokens.join('\n'))
}

/**
 * Attaches the GraphQL operation and the API key that sent it to the Sentry trace and to any
 * error captured during the request. It runs before validation, so rejected documents are
 * recorded too.
 *
 * Span attributes use the `consumer.*` prefix because Sentry's server-side scrubbing redacts
 * attribute names that contain `api_key`.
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
        if (activeSpan?.isRecording()) {
          Sentry.getRootSpan(activeSpan).setAttributes({
            'graphql.operation.name': operation.name,
            'graphql.document': operation.document,
            'graphql.document.hash': operation.document && hashDocument(operation.document),
            'graphql.variables': operation.variables,
            'consumer.id': apiKey?.id ?? 'anonymous',
            'consumer.name': apiKey?.name ?? 'anonymous',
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
