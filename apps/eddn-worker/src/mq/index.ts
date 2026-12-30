import type { Worker } from 'bullmq'
import logger from '../utils/logger.js'
import { createEddnWorker } from './queues/eddn/index.js'
import {
  createMaintenanceQueue,
  createMaintenanceWorker,
  scheduleGalaxyTickDetection,
  scheduleHistoryRetention,
} from './queues/maintenance/index.js'
import * as Sentry from '@sentry/node'

export const initMQ = () => {
  const maintenanceQueue = createMaintenanceQueue()
  scheduleHistoryRetention(maintenanceQueue).catch((error: unknown) => {
    logger.error(error, '[EDDN Worker] Failed to register history retention scheduler')
    Sentry.captureException(error, {
      tags: { component: 'bullmq-scheduler', scheduler: 'history-retention' },
      level: 'error',
    })
  })

  scheduleGalaxyTickDetection(maintenanceQueue).catch((error: unknown) => {
    logger.error(error, '[EDDN Worker] Failed to register galaxy tick detection scheduler')
    Sentry.captureException(error, {
      tags: { component: 'bullmq-scheduler', scheduler: 'galaxy-tick-detection' },
      level: 'error',
    })
  })

  const bullMQWorkers: Worker[] = [createEddnWorker(), createMaintenanceWorker()]
  bullMQWorkers.forEach((worker) => {
    worker.on('failed', (job, error) => {
      if (job) {
        logger.error(new Error(job.failedReason), `[BullMQ] Job: ${job.name}:${job.id} - FAILED`)

        // Only capture to Sentry if max attempts reached (permanent failure)
        if (job.attemptsMade >= (job.opts.attempts || 3)) {
          // Maintenance jobs have no EDDN message
          const eddnEvent: string = job.data?.message?.event ?? 'none'
          Sentry.captureException(error, {
            tags: {
              component: 'bullmq-worker',
              event_type: 'job_failed_permanently',
              eddn_event: eddnEvent,
              job_id: job.id || 'unknown',
            },
            contexts: {
              job: {
                id: job.id,
                name: job.name,
                attemptsMade: job.attemptsMade,
                maxAttempts: job.opts.attempts,
                failedReason: job.failedReason,
              },
            },
            level: 'error',
            // Job names contain the star system, so grouping by name would open an issue per system.
            fingerprint: ['bullmq', 'permanent_failure', eddnEvent, '{{ default }}'],
          })
        }
      } else {
        logger.error(
          new Error('Unknown job failed'),
          `[BullMQ] Worker: ${worker.name} UNKNOWN JOB FAILED`
        )

        Sentry.captureMessage(`Unknown job failed in worker ${worker.name}`, {
          level: 'error',
          tags: {
            component: 'bullmq-worker',
            worker_name: worker.name,
          },
        })
      }
    })
    worker.on('error', (error) => {
      logger.error(error, `[BullMQ] Worker: ${worker.name} - ERROR`)
      Sentry.captureException(error, {
        tags: {
          component: 'bullmq-worker',
          worker_name: worker.name,
          error_type: 'worker_error',
        },
        level: 'error',
      })
    })
    worker.on('active', (job) => {
      logger.debug(job.data, `[BullMQ] Job: ${job.name}:${job.id} - ACTIVE`)
      Sentry.getCurrentScope().setContext('active_job', {
        id: job.id,
        name: job.name,
        // Maintenance jobs have no EDDN message
        event: job.data?.message?.event,
      })
    })
    worker.on('completed', (job) => {
      logger.debug(job.returnvalue, `[BullMQ] Job: ${job.name}:${job.id} - COMPLETED`)
      Sentry.getCurrentScope().setContext('active_job', null)
    })
    worker.on('closed', () => {
      logger.debug(`[BullMQ] Worker: ${worker.name} - CLOSED`)
      Sentry.addBreadcrumb({
        category: 'bullmq',
        message: `Worker ${worker.name} closed`,
        level: 'info',
      })
    })
  })

  return { bullMQWorkers, bullMQQueues: [maintenanceQueue] }
}
