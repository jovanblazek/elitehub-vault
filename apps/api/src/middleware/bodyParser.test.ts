import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import Koa from 'koa'
import { afterAll, beforeAll, test } from 'vitest'
import { MAX_REQUEST_BYTES } from '../postgraphile/limits.js'
import { bodyParser } from './bodyParser.js'

const app = new Koa()
app.use(bodyParser)
app.use((ctx) => {
  ctx.body = { ok: true }
})
let server: Server
let url = ''

beforeAll(async () => {
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/graphql`
})

afterAll(() => {
  server.close()
})

// `{"query":""}` is 12 bytes.
const postJson = (size: number) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: 'x'.repeat(size - 12) }),
  })

test('bodyParser accepts a body at the size limit', async () => {
  const response = await postJson(MAX_REQUEST_BYTES)
  assert.equal(response.status, 200)
})

test('bodyParser rejects a body over the size limit with 413', async () => {
  const response = await postJson(MAX_REQUEST_BYTES + 1)
  assert.equal(response.status, 413)
})
