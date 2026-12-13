import { Queue, Worker } from 'bullmq'
import logger from '../../../utils/logger.js'
import { Redis } from '../../../utils/redis.js'
import { runHistoryRetention } from './historyRetention.js'

// Only this worker uses the maintenance queue, so its config stays here and not in queue-contracts
const MAINTENANCE_QUEUE_NAME = 'maintenance'
const HISTORY_RETENTION_JOB_NAME = 'history-retention'
const HISTORY_RETENTION_SCHEDULER_ID = 'history-retention-hourly'
const HISTORY_RETENTION_INTERVAL_MS = 60 * 60 * 1000

type HistoryRetentionJobPayload = Record<string, never>

const maintenanceJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 60_000,
  },
  removeOnComplete: true,
  removeOnFail: true,
}

export const createMaintenanceQueue = () =>
  new Queue<HistoryRetentionJobPayload>(MAINTENANCE_QUEUE_NAME, {
    connection: Redis,
    defaultJobOptions: maintenanceJobOptions,
  })

export const scheduleHistoryRetention = async (queue: Queue<HistoryRetentionJobPayload>) => {
  await queue.upsertJobScheduler(
    HISTORY_RETENTION_SCHEDULER_ID,
    { every: HISTORY_RETENTION_INTERVAL_MS },
    {
      name: HISTORY_RETENTION_JOB_NAME,
      data: {},
      opts: maintenanceJobOptions,
    }
  )
  logger.info('[EDDN Worker] History retention scheduler registered')
}

export const createMaintenanceWorker = () =>
  new Worker<HistoryRetentionJobPayload>(
    MAINTENANCE_QUEUE_NAME,
    async (job) => {
      switch (job.name) {
        case HISTORY_RETENTION_JOB_NAME:
          return runHistoryRetention()
        default:
          throw new Error(`[EDDN Worker] Unknown maintenance job: ${job.name}`)
      }
    },
    { connection: Redis, concurrency: 1 }
  )
