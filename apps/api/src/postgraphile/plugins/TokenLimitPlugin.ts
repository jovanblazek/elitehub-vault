import { Lexer, Source, TokenKind } from 'postgraphile/graphql'
import { httpError } from 'postgraphile/grafserv'

export const MAX_TOKENS = 1000

const countTokens = (query: string) => {
  const lexer = new Lexer(new Source(query))
  let count = 0
  try {
    while (lexer.advance().kind !== TokenKind.EOF && count <= MAX_TOKENS) {
      count += 1
    }
  } catch {
    // Syntax errors are reported by the real parse
  }
  return count
}

// graphql-armor's maxTokens is an Apollo plugin, so it does not run under grafserv
export const TokenLimitPlugin: GraphileConfig.Plugin = {
  name: 'TokenLimitPlugin',
  grafserv: {
    middleware: {
      processGraphQLRequestBody(next, event) {
        const { query } = event.body
        if (typeof query === 'string' && countTokens(query) > MAX_TOKENS) {
          throw httpError(400, `Document contains more than ${MAX_TOKENS} tokens`)
        }
        return next()
      },
    },
  },
}
