import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { isSupportedEddnMessage, type EDDNJournalMessage } from '@elitehub/eddn-contracts'
import { createEddnQueueOptions } from '@elitehub/queue-contracts'
import { renderContract } from './renderContract.js'

type FilterFixtures = {
  now: string
  cases: { name: string; jobName: string | null; message: EDDNJournalMessage }[]
}

const readProjectFile = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the generated Rust contract is up to date', () => {
  expect(
    readProjectFile('src/contract.rs'),
    'Run `pnpm --filter @elitehub/eddn-listener-rs contract:generate` and commit the result'
  ).toBe(renderContract())
})

// The generator exports only the default job options, so Rust would ignore any other queue option.
test('no queue option is missing from the Rust contract', () => {
  expect(Object.keys(createEddnQueueOptions({})).toSorted()).toEqual([
    'connection',
    'defaultJobOptions',
  ])
})

const fixtures: FilterFixtures = JSON.parse(readProjectFile('fixtures/filter.json'))

// src/filter.rs runs the same cases, so the two filters cannot drift apart.
test.each(fixtures.cases)('TypeScript filter: $name', ({ jobName, message }) => {
  const supported =
    isSupportedEddnMessage(message, Date.parse(fixtures.now)) && Boolean(message.message.StarSystem)

  expect(supported).toBe(jobName !== null)
})
