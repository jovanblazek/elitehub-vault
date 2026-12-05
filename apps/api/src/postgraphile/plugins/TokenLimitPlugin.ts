import { Lexer, Source, TokenKind } from 'postgraphile/graphql'
import { httpError } from 'postgraphile/grafserv'
import { MAX_DOCUMENT_TOKENS } from '../limits.js'

const exceedsTokenLimit = (query: string, maxTokens: number): boolean => {
  const lexer = new Lexer(new Source(query))
  let count = 0
  try {
    // advance() skips comments, like the parser's maxTokens option.
    while (lexer.advance().kind !== TokenKind.EOF) {
      count += 1
      if (count > maxTokens) {
        return true
      }
    }
  } catch {
    // Leave syntax errors to the real parser.
  }
  return false
}

/**
 * Reject GraphQL documents with too many tokens before grafserv parses and validates them.
 * Validation time grows fast with document size, so this check must run first.
 * graphql-armor's token limit is an Apollo plugin, so it does not apply here.
 */
export const TokenLimitPlugin: GraphileConfig.Plugin = {
  name: 'TokenLimitPlugin',
  grafserv: {
    middleware: {
      processGraphQLRequestBody(next, event) {
        const { query } = event.body
        if (typeof query === 'string' && exceedsTokenLimit(query, MAX_DOCUMENT_TOKENS)) {
          throw httpError(400, `Document contains more than ${MAX_DOCUMENT_TOKENS} tokens.`)
        }
        return next()
      },
    },
  },
}
