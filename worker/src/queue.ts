export const QUEUE = 'analysis:queue'
export const PROCESSING = 'analysis:processing'
export const leaseKey = (jobId: string) => `analysis:lease:${jobId}`

export const LEASE_TTL_S = 120
export const HEARTBEAT_MS = 30_000
export const QUEUE_SCAN = 200
export const SMALL_JOB_GAMES = 10
export const REAP_EVERY_MS = 5 * 60_000
export const MAX_RETRIES = 2

export interface QueueRedis {
  lrange(key: string, start: number, stop: number): Promise<string[]>
  lrem(key: string, count: number, value: string): Promise<number>
  lpush(key: string, value: string): Promise<number>
  rpush(key: string, value: string): Promise<number>
  set(key: string, value: string, opts: { nx?: true; ex: number }): Promise<unknown>
  del(key: string): Promise<number>
  exists(key: string): Promise<number>
}

export interface QueuedJob {
  jobId: string
  gameCount?: number
  retryCount?: number
}

export interface Claimed<J extends QueuedJob = QueuedJob> {
  job: J
  raw: string
}

function parse<J extends QueuedJob>(raw: string): J | null {
  try {
    const job = JSON.parse(raw)
    return job && typeof job === 'object' && typeof job.jobId === 'string' ? (job as J) : null
  } catch {
    return null
  }
}

export function isSmallJob(job: QueuedJob): boolean {
  return typeof job.gameCount === 'number' && job.gameCount <= SMALL_JOB_GAMES
}

export function claimOrder(queued: string[]): string[] {
  const oldestFirst = [...queued].reverse()
  const unreadable: string[] = []
  const small: string[] = []
  const big: string[] = []
  for (const raw of oldestFirst) {
    const job = parse(raw)
    ;(!job ? unreadable : isSmallJob(job) ? small : big).push(raw)
  }
  return [...unreadable, ...small, ...big]
}

export async function claimJob<J extends QueuedJob = QueuedJob>(
  redis: QueueRedis,
  workerId: string
): Promise<Claimed<J> | null> {
  const queued = await redis.lrange(QUEUE, -QUEUE_SCAN, -1)
  if (queued.length === 0) return null

  for (const raw of claimOrder(queued)) {
    const job = parse<J>(raw)
    if (!job) {
      const removed = await redis.lrem(QUEUE, -1, raw)
      if (removed > 0) console.error(`[queue] dropped an unreadable job: ${raw.slice(0, 120)}`)
      continue
    }
    const leased = await redis.set(leaseKey(job.jobId), workerId, { nx: true, ex: LEASE_TTL_S })
    if (leased === null || leased === undefined) continue
    await redis.lpush(PROCESSING, raw)
    const removed = await redis.lrem(QUEUE, -1, raw)
    if (removed === 0) {
      await redis.lrem(PROCESSING, 1, raw)
      await redis.del(leaseKey(job.jobId))
      continue
    }
    return { job, raw }
  }
  return null
}

export function startHeartbeat(
  redis: QueueRedis,
  claimed: Claimed<QueuedJob>,
  workerId: string,
  everyMs = HEARTBEAT_MS
): () => void {
  const timer = setInterval(() => {
    redis
      .set(leaseKey(claimed.job.jobId), workerId, { ex: LEASE_TTL_S })
      .catch((err) => console.error(`[queue] lease renewal failed for ${claimed.job.jobId}:`, err))
  }, everyMs)
  timer.unref?.()
  return () => clearInterval(timer)
}

export async function releaseJob(redis: QueueRedis, claimed: Claimed): Promise<void> {
  await redis.lrem(PROCESSING, 1, claimed.raw)
  await redis.del(leaseKey(claimed.job.jobId))
}

export interface ReapHooks<J extends QueuedJob = QueuedJob> {
  requeued(job: J): Promise<void>
  failed(job: J, reason: string): Promise<void>
}

export const WORKER_GONE = 'The analysis stopped part way (the worker restarted). Please try again.'

export async function reapLostJobs<J extends QueuedJob = QueuedJob>(
  redis: QueueRedis,
  hooks: ReapHooks<J>
): Promise<number> {
  const processing = await redis.lrange(PROCESSING, 0, -1)
  let reaped = 0
  for (const raw of processing) {
    const job = parse<J>(raw)
    if (job && (await redis.exists(leaseKey(job.jobId))) > 0) continue
    if ((await redis.lrem(PROCESSING, 1, raw)) === 0) continue
    reaped++
    if (!job) continue
    await redis.lrem(QUEUE, 0, raw)
    const retryCount = job.retryCount ?? 0
    if (retryCount < MAX_RETRIES) {
      console.log(`[queue] job ${job.jobId} lost its worker; back at the front (attempt ${retryCount + 1}/${MAX_RETRIES})`)
      await redis.rpush(QUEUE, JSON.stringify({ ...job, retryCount: retryCount + 1 }))
      await hooks.requeued(job)
    } else {
      console.log(`[queue] job ${job.jobId} lost its worker and has no retries left`)
      await hooks.failed(job, WORKER_GONE)
    }
  }
  return reaped
}
