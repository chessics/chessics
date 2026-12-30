import { createHash } from 'node:crypto'
import { Redis } from '@upstash/redis'
import { parseHeadline, type ReportHeadline } from '@/lib/report/headline'
import type { BatchPatternGroup } from '@/lib/supabase/types'

export const RECOUNT_RULES_SHA = '7a774d665aa507c1a2b7bc786e1d29aad873d1542743ca406cedcdc394c86dad'

export const RECOUNT_TTL_S = 7 * 24 * 60 * 60

export const RECOUNT_TIMEOUT_MS = 500

export interface CachedRecount {
  groups: BatchPatternGroup[]
  chainGames: number
  outOfNowhere: string[]
  headline?: ReportHeadline | null
}

export interface RecountStore {
  get(key: string): Promise<unknown>
  set(key: string, value: string, ttlSeconds: number): Promise<unknown>
}

export function recountKey(batchId: string): string {
  return `report-recount:${RECOUNT_RULES_SHA.slice(0, 16)}:${batchId}`
}

export function recountFingerprint(input: {
  groups: readonly BatchPatternGroup[]
  gameIds: readonly string[]
  games: ReadonlyArray<{ id: string; result: string | null; played_at: string | null; opponent_username: string | null; user_color: string }>
  analyses: ReadonlyArray<{ id: string; game_id: string }>
}): string {
  const byId = <T extends { id: string }>(rows: readonly T[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const body = JSON.stringify([
    input.groups,
    [...input.gameIds].sort(),
    byId(input.games).map((g) => [g.id, g.result, g.played_at, g.opponent_username, g.user_color]),
    byId(input.analyses).map((a) => [a.id, a.game_id]),
  ])
  return createHash('sha256').update(body).digest('hex')
}

export function serializeRecount(fingerprint: string, recount: CachedRecount): string {
  return JSON.stringify({ fingerprint, ...recount })
}

const isGroup = (g: unknown): g is BatchPatternGroup => {
  const r = g as Record<string, unknown> | null
  return (
    !!r &&
    typeof r === 'object' &&
    typeof r.tag === 'string' &&
    typeof r.label === 'string' &&
    typeof r.score === 'number' &&
    typeof r.recurring === 'boolean' &&
    Array.isArray(r.gameIds) &&
    r.gameIds.every((id) => typeof id === 'string')
  )
}

export function parseCachedRecount(raw: unknown, fingerprint: string): CachedRecount | null {
  let value = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  const r = value as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || r.fingerprint !== fingerprint) return null
  const { groups, chainGames, outOfNowhere } = r
  if (!Array.isArray(groups) || !groups.every(isGroup)) return null
  if (typeof chainGames !== 'number' || !Number.isInteger(chainGames) || chainGames < 0) return null
  if (!Array.isArray(outOfNowhere) || !outOfNowhere.every((id) => typeof id === 'string')) return null
  if (r.headline === undefined) return { groups, chainGames, outOfNowhere }
  const headline = parseHeadline(r.headline)
  return headline === undefined ? null : { groups, chainGames, outOfNowhere, headline }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

let upstash: RecountStore | null | undefined
export function recountStore(): RecountStore | null {
  if (upstash === undefined) {
    const url = process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN
    upstash = null
    if (url && token) {
      try {
        const redis = new Redis({ url, token, retry: false, automaticDeserialization: false })
        upstash = {
          get: (key) => redis.get(key),
          set: (key, value, ttlSeconds) => redis.set(key, value, { ex: ttlSeconds }),
        }
      } catch {
        console.error('[recount-cache] Redis would not start; recounting every visit')
      }
    }
  }
  return upstash
}

const errorName = (err: unknown) => (err instanceof Error ? err.name : typeof err)

export async function readRecount(store: RecountStore | null, batchId: string): Promise<{ value: unknown; failed: boolean }> {
  if (!store) return { value: null, failed: false }
  try {
    return { value: await withTimeout(store.get(recountKey(batchId)), RECOUNT_TIMEOUT_MS), failed: false }
  } catch (err) {
    console.error(`[recount-cache] read failed (${errorName(err)}), recounting`)
    return { value: null, failed: true }
  }
}

export async function saveRecount(store: RecountStore | null, batchId: string, fingerprint: string, recount: CachedRecount): Promise<void> {
  if (!store) return
  try {
    await withTimeout(store.set(recountKey(batchId), serializeRecount(fingerprint, recount), RECOUNT_TTL_S), RECOUNT_TIMEOUT_MS)
  } catch (err) {
    console.error(`[recount-cache] save failed (${errorName(err)})`)
  }
}
