import { Queue, Worker } from 'bullmq'
import {
  createMaintenanceDefaultJobOptions,
  createMaintenanceQueueOptions,
  createMaintenanceWorkerOptions,
  HISTORY_RETENTION_INTERVAL_MS,
  HISTORY_RETENTION_JOB_NAME,
  HISTORY_RETENTION_SCHEDULER_ID,
  type HistoryRetentionJobPayload,
  QueueNames,
} from '@elitehub/queue-contracts'
import logger from '../../../utils/logger.js'
import { Redis } from '../../../utils/redis.js'
import { runHistoryRetention } from './historyRetention.js'

export const createMaintenanceQueue = () =>
  new Queue<HistoryRetentionJobPayload>(
    QueueNames.maintenance,
    createMaintenanceQueueOptions(Redis)
  )

// A fixed scheduler ID makes every worker replica upsert the same scheduler,
// so the job runs once per interval across all replicas.
export const scheduleHistoryRetention = async (queue: Queue<HistoryRetentionJobPayload>) => {
  await queue.upsertJobScheduler(
    HISTORY_RETENTION_SCHEDULER_ID,
    { every: HISTORY_RETENTION_INTERVAL_MS },
    {
      name: HISTORY_RETENTION_JOB_NAME,
      data: {},
      opts: createMaintenanceDefaultJobOptions(),
    }
  )
  logger.info('[EDDN Worker] History retention scheduler registered')
}

export const createMaintenanceWorker = () =>
  new Worker<HistoryRetentionJobPayload>(
    QueueNames.maintenance,
    async (job) => {
      switch (job.name) {
        case HISTORY_RETENTION_JOB_NAME:
          return runHistoryRetention()
        default:
          throw new Error(`[EDDN Worker] Unknown maintenance job: ${job.name}`)
      }
    },
    createMaintenanceWorkerOptions(Redis)
  )
