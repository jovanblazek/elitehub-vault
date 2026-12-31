import { Worker } from 'bullmq'
import { createEddnWorkerOptions, QueueNames } from '@elitehub/queue-contracts'
import type { EDDNJournalMessage } from '@elitehub/eddn-contracts'
import logger from '../../../utils/logger.js'
import { Redis } from '../../../utils/redis.js'
import { processFSDJumpEvent } from './events/fsdJump.js'
import { processLocationEvent } from './events/location.js'
import { processDockedEvent } from './events/docked.js'
import * as Sentry from '@sentry/node'

export const createEddnWorker = () =>
  new Worker<EDDNJournalMessage>(
    QueueNames.eddn,
    async (job) => {
      const queueWaitMs = Math.max(0, (job.processedOn ?? Date.now()) - job.timestamp)

      return await Sentry.startNewTrace(() =>
        Sentry.startSpan(
          {
            op: 'queue.process',
            name: `Process ${job.data.message.event}`,
            attributes: {
              'job.id': job.id || 'unknown',
              'job.name': job.name || 'unknown',
              'job.attempt': job.attemptsMade,
              'job.queue_wait_ms': queueWaitMs,
            },
          },
          async () => {
            const { event } = job.data.message
            Sentry.addBreadcrumb({
              category: 'bullmq',
              message: `Processing job ${job.name}`,
              level: 'info',
              data: {
                event,
                attempt: job.attemptsMade,
                queueWaitMs,
              },
            })

            switch (event) {
              case 'FSDJump':
                await processFSDJumpEvent(job.data.message)
                break
              case 'Docked':
                await processDockedEvent(job.data.message)
                break
              case 'Location':
                await processLocationEvent(job.data.message)
                break
              // The listener drops this event, so it only arrives by mistake.
              case 'CarrierJump':
              default:
                logger.warn({ event }, '[EDDN Worker] Unknown event type')
            }
          }
        )
      )
    },
    createEddnWorkerOptions(Redis)
  )
