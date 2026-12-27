import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { deflateSync } from 'node:zlib'
import { Worker, type Job } from 'bullmq'
import { expect, test } from 'vitest'
import { Publisher } from 'zeromq'
import type { EDDNJournalMessage } from '@elitehub/eddn-contracts'
import {
  createEddnQueueOptions,
  createEddnWorkerOptions,
  QueueNames,
} from '@elitehub/queue-contracts'
import { env } from './env.js'

test('a BullMQ worker receives what the Rust listener enqueued', { timeout: 30_000 }, async () => {
  if (!env.redisPort || !env.listenerBinary) {
    throw new Error('Set E2E_REDIS_PORT to a throwaway Redis and E2E_LISTENER_BINARY')
  }
  const publisher = new Publisher()
  await publisher.bind('tcp://127.0.0.1:*')
  const listener = spawn(env.listenerBinary, {
    stdio: 'inherit',
    env: {
      EDDN_URL: publisher.lastEndpoint ?? '',
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: String(env.redisPort),
    },
  })
  const connection = { host: '127.0.0.1', port: env.redisPort, maxRetriesPerRequest: null }
  let resolveJob: (job: Job<EDDNJournalMessage>) => void
  const received = new Promise<Job<EDDNJournalMessage>>((resolve) => {
    resolveJob = resolve
  })
  const worker = new Worker<EDDNJournalMessage>(
    QueueNames.eddn,
    async (job) => resolveJob(job),
    createEddnWorkerOptions(connection)
  )

  // The number and key order would change if Rust rebuilt the payload instead of forwarding it.
  const payload = JSON.stringify({
    $schemaRef: 'https://eddn.edcd.io/schemas/journal/1',
    message: {
      timestamp: new Date().toISOString(),
      event: 'FSDJump',
      StarSystem: 'Sol ☃ "quoted"',
      SystemAddress: 10_477_373_803,
      StarPos: [0.1, 30_000.031_25, 1e-7],
      Factions: [{ Name: 'Mother Gaia', Influence: 0.300_000_000_000_000_04 }],
      UnknownField: { nested: [null, true] },
    },
    header: { softwareName: 'EDDiscovery', softwareVersion: '1', gameversion: '4.1.0.0' },
  })
  // A publisher drops messages until the listener has subscribed.
  const publishing = setInterval(() => void publisher.send(deflateSync(payload)), 200)

  try {
    const job = await received
    const { defaultJobOptions } = createEddnQueueOptions(connection)

    expect(job.name).toBe('journal-processing:FSDJump:Sol ☃ "quoted"')
    expect(JSON.stringify(job.data)).toBe(payload)
    expect(job.opts).toMatchObject({ ...defaultJobOptions })
    expect(Math.abs(Date.now() - job.timestamp)).toBeLessThan(10_000)
  } finally {
    clearInterval(publishing)
    listener.kill('SIGTERM')
    const [exitCode] = await once(listener, 'exit')
    await worker.close()
    publisher.close()
    expect(exitCode).toBe(0)
  }
})
