import assert from 'node:assert/strict'
import { test } from 'vitest'
import { MAX_DOCUMENT_TOKENS } from '../limits.js'
import { TokenLimitPlugin } from './TokenLimitPlugin.js'

type Middleware = (next: () => unknown, event: { body: { query: unknown } }) => unknown

const processBody = TokenLimitPlugin.grafserv!.middleware!
  .processGraphQLRequestBody as unknown as Middleware

// `{ systems { nodes {` is 5 tokens and `} } }` is 3 tokens.
const documentWithTokens = (tokens: number) =>
  `{ systems { nodes { ${Array(tokens - 8)
    .fill('name')
    .join(' ')} } } }`

const run = (query: string) => {
  let nextCalls = 0
  processBody(
    () => {
      nextCalls += 1
    },
    { body: { query } }
  )
  return nextCalls
}

test('TokenLimitPlugin passes a document at the token limit', () => {
  assert.equal(run(documentWithTokens(MAX_DOCUMENT_TOKENS)), 1)
})

test('TokenLimitPlugin does not count comments', () => {
  const query = '# comment\n'.repeat(MAX_DOCUMENT_TOKENS) + documentWithTokens(MAX_DOCUMENT_TOKENS)
  assert.equal(run(query), 1)
})

test('TokenLimitPlugin rejects a document over the token limit with 400', () => {
  assert.throws(
    () => run(documentWithTokens(MAX_DOCUMENT_TOKENS + 1)),
    (error: { message: string; extensions?: { statusCode?: number } }) => {
      assert.equal(error.extensions?.statusCode, 400)
      assert.match(error.message, /more than 1000 tokens/)
      return true
    }
  )
})
