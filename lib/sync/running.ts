import { createHash } from 'node:crypto'
import type { Redis } from '@upstash/redis'
import { jobIsLost } from '@/lib/sync/job-status'

type Store = Pick<Redis, 'get' | 'set' | 'exists' | 'eval'>

export const SHARE_TTL_S = 24 * 3600
export const RUNNING_TTL_S = 6 * 3600
export const STARTING_MS = 60_000
const GUEST_TTL_S = 7 * 24 * 3600

export interface Held {
  jobId: string
  token: string
  gameCount: number
  at: number
}

const pack = (h: Held) => [h.jobId, h.token, h.gameCount, h.at].join('|')

function unpack(raw: unknown): Held | null {
  if (typeof raw !== 'string') return null
  const [jobId, token, gameCount, at] = raw.split('|')
  if (!jobId || token === undefined || !Number.isFinite(Number(gameCount)) || !Number.isFinite(Number(at))) return null
  return { jobId, token, gameCount: Number(gameCount), at: Number(at) }
}

export const guestShareKey = (signature: string) => `analysis:same:${signature}`
export const batchKey = (userId: string, account: string) => `analysis:batch:${userId}:${account}`

export const reuseKey = (platform: string, username: string, level: number) =>
  `analysis:last:${createHash('sha256').update(JSON.stringify([platform, username.toLowerCase(), level])).digest('hex')}`

const resultKey = (token: string) => `guest:${token}:result`
const pointerKey = (token: string) => `guest:${token}:same-as`
const sharedKey = (token: string) => `guest:${token}:shared`

export type Found = { held: Held; state: 'running' | 'finished' }

export async function findRunning(redis: Store, key: string, now = Date.now()): Promise<{ found: Found | null; seen: string }> {
  const raw = await redis.get(key)
  const held = unpack(raw)
  const seen = typeof raw === 'string' ? raw : ''
  if (!held) return { found: null, seen }
  if (held.token && (await redis.exists(resultKey(held.token))) > 0) return { found: { held, state: 'finished' }, seen }
  const status = await redis.get(`job:${held.jobId}`)
  const record = (typeof status === 'string' ? JSON.parse(status) : status) as { status?: unknown; updatedAt?: unknown } | null
  const running = record
    ? (record.status === 'queued' || record.status === 'processing') && !jobIsLost(record, now)
    : now - held.at < STARTING_MS
  return { found: running ? { held, state: 'running' } : null, seen }
}

const TAKE_IF_UNCHANGED =
  "local now = redis.call('get', KEYS[1]) or '' if now ~= ARGV[1] then return 0 end redis.call('set', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1"

export async function takeRunning(redis: Store, key: string, seen: string, held: Held, ttlSeconds: number): Promise<boolean> {
  return Number(await redis.eval(TAKE_IF_UNCHANGED, [key], [seen, pack(held), String(ttlSeconds)])) !== 0
}

export async function shareGuestResult(redis: Store, token: string, leader: string): Promise<void> {
  if (token === leader) return
  await redis.set(sharedKey(leader), '1', { ex: GUEST_TTL_S })
  await redis.set(pointerKey(token), leader, { ex: GUEST_TTL_S })
}

export async function isShared(redis: Pick<Redis, 'exists'>, token: string): Promise<boolean> {
  return (await redis.exists(sharedKey(token))) > 0
}

export async function guestResultExists(redis: Pick<Redis, 'get' | 'exists'>, token: string): Promise<boolean> {
  if ((await redis.exists(resultKey(token))) > 0) return true
  const leader = await redis.get(pointerKey(token))
  return typeof leader === 'string' && (await redis.exists(resultKey(leader))) > 0
}

export async function readGuestResult<T extends { sessionToken: string }>(
  redis: Pick<Redis, 'get' | 'set'>,
  token: string
): Promise<T | null> {
  const parse = (raw: unknown) => (typeof raw === 'string' ? JSON.parse(raw) : raw) as T | null
  const own = await redis.get(resultKey(token))
  if (own) return parse(own)
  const leader = await redis.get(pointerKey(token))
  if (typeof leader !== 'string') return null
  const theirs = parse(await redis.get(resultKey(leader)))
  if (!theirs) return null
  const mine = { ...theirs, sessionToken: token }
  try {
    await redis.set(resultKey(token), JSON.stringify(mine), { ex: GUEST_TTL_S })
  } catch (err) {
    console.error('[guest] shared report not copied; it is still readable:', err)
  }
  return mine
}
