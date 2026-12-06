import type { QueueOptions, WorkerOptions } from 'bullmq'

export const HISTORY_RETENTION_JOB_NAME = 'history-retention'
export const HISTORY_RETENTION_SCHEDULER_ID = 'history-retention-hourly'
export const HISTORY_RETENTION_INTERVAL_MS = 60 * 60 * 1000

export type HistoryRetentionJobPayload = Record<string, never>

export const createMaintenanceDefaultJobOptions = () => ({
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 60_000,
  },
  removeOnComplete: true,
  removeOnFail: true,
})

export const createMaintenanceQueueOptions = (
  connection: QueueOptions['connection']
): QueueOptions => ({
  connection,
  defaultJobOptions: createMaintenanceDefaultJobOptions(),
})

export const createMaintenanceWorkerOptions = (
  connection: WorkerOptions['connection']
): WorkerOptions => ({
  connection,
  concurrency: 1,
})
