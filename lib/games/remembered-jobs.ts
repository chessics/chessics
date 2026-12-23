import { RUNNING_JOB_WINDOW_MS } from './analyze-job'

const KEY = 'chessics_row_jobs'

export interface RememberedJob {
  gameId: string
  jobId: string
  startedAt: number
}

function read(): RememberedJob[] {
  try {
    const list: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list)
      ? list.filter((j): j is RememberedJob => typeof j?.gameId === 'string' && typeof j?.jobId === 'string' && typeof j?.startedAt === 'number')
      : []
  } catch {
    return []
  }
}

function write(jobs: RememberedJob[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(jobs))
  } catch {
  }
}

export function rememberedJobs(now = Date.now()): RememberedJob[] {
  return read().filter((j) => now - j.startedAt < RUNNING_JOB_WINDOW_MS)
}

export function rememberJob(gameId: string, jobId: string, startedAt: number): void {
  write([...rememberedJobs().filter((j) => j.gameId !== gameId), { gameId, jobId, startedAt }])
}

export function forgetJob(gameId: string): void {
  write(read().filter((j) => j.gameId !== gameId))
}
