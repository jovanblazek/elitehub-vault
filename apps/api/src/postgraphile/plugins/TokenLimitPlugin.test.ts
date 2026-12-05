import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { MAX_TOKENS, TokenLimitPlugin } from './TokenLimitPlugin.js'

const processBody = TokenLimitPlugin.grafserv!.middleware!.processGraphQLRequestBody as unknown as (
  next: () => void,
  event: { body: { query: string } }
) => void

// `{ a { b {` and `} } }` add 8 tokens
const queryWithTokens = (tokens: number) => `{ a { b { ${'c '.repeat(tokens - 8)}} } }`

test('TokenLimitPlugin allows a document at the limit', () => {
  const next = vi.fn()
  processBody(next, { body: { query: queryWithTokens(MAX_TOKENS) } })
  assert.equal(next.mock.calls.length, 1)
})

test('TokenLimitPlugin rejects a document over the limit with 400', () => {
  const next = vi.fn()
  assert.throws(
    () => processBody(next, { body: { query: queryWithTokens(MAX_TOKENS + 1) } }),
    (error: { extensions?: { statusCode?: number } }) => error.extensions?.statusCode === 400
  )
  assert.equal(next.mock.calls.length, 0)
})
