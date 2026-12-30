import { Queue, Worker } from 'bullmq'
import logger from '../../../utils/logger.js'
import { Redis } from '../../../utils/redis.js'
import { runGalaxyTickDetection } from './galaxyTickDetection.js'
import { runHistoryRetention } from './historyRetention.js'

const MAINTENANCE_QUEUE_NAME = 'maintenance'
const HISTORY_RETENTION_JOB_NAME = 'history-retention'
const HISTORY_RETENTION_SCHEDULER_ID = 'history-retention-hourly'
const HISTORY_RETENTION_INTERVAL_MS = 60 * 60 * 1000
const GALAXY_TICK_DETECTION_JOB_NAME = 'galaxy-tick-detection'
const GALAXY_TICK_DETECTION_SCHEDULER_ID = 'galaxy-tick-detection'
const GALAXY_TICK_DETECTION_INTERVAL_MS = 2 * 60 * 1000

type MaintenanceJobPayload = Record<string, never>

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
  new Queue<MaintenanceJobPayload>(MAINTENANCE_QUEUE_NAME, {
    connection: Redis,
    defaultJobOptions: maintenanceJobOptions,
  })

export const scheduleHistoryRetention = async (queue: Queue<MaintenanceJobPayload>) => {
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

export const scheduleGalaxyTickDetection = async (queue: Queue<MaintenanceJobPayload>) => {
  await queue.upsertJobScheduler(
    GALAXY_TICK_DETECTION_SCHEDULER_ID,
    { every: GALAXY_TICK_DETECTION_INTERVAL_MS },
    {
      name: GALAXY_TICK_DETECTION_JOB_NAME,
      data: {},
      // The next run does the same work, so a retry gains nothing.
      opts: { ...maintenanceJobOptions, attempts: 1 },
    }
  )
  logger.info('[EDDN Worker] Galaxy tick detection scheduler registered')
}

export const createMaintenanceWorker = () =>
  new Worker<MaintenanceJobPayload>(
    MAINTENANCE_QUEUE_NAME,
    async (job) => {
      switch (job.name) {
        case HISTORY_RETENTION_JOB_NAME:
          return runHistoryRetention()
        case GALAXY_TICK_DETECTION_JOB_NAME:
          return runGalaxyTickDetection()
        default:
          throw new Error(`[EDDN Worker] Unknown maintenance job: ${job.name}`)
      }
    },
    { connection: Redis, concurrency: 1 }
  )
