import { createHash, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { linkedAccountsEnabled } from '@/lib/flags'
import { listAccounts } from '@/lib/accounts/store'
import { cleanStored } from '@/lib/settings/prefs'
import { allRows } from '@/lib/supabase/row-cap'
import { accountOwners, importAccountPlatform, PLATFORMS, type ImportRedis, type Platform } from './account'

export const DAY_S = 86_400
export const AROUND_S = 30 * DAY_S
export const EACH_EVERY_S = 6 * 3600
export const PLAYERS_A_TIME = 3

export const visitedKey = (userId: string) => `import:visited:${userId}`
export const backgroundKey = (userId: string) => `import:background:${userId}`

export interface BackgroundRedis extends ImportRedis {
  mget(...keys: string[]): Promise<unknown[]>
}

export function isWorker(authorization: string | null, key: string | undefined = process.env.BACKGROUND_KEY): boolean {
  if (!key?.trim()) return false
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(authorization ?? ''), digest(`Bearer ${key.trim()}`))
}

export interface Player {
  id: string
  created_at: string
}

export async function playersDue(players: readonly Player[], redis: Pick<BackgroundRedis, 'mget'>, now: number): Promise<string[]> {
  if (players.length === 0) return []
  const values = await redis.mget(...players.map((p) => visitedKey(p.id)), ...players.map((p) => backgroundKey(p.id)))
  return players
    .filter((p, i) => {
      const around = values[i] != null || now - Date.parse(p.created_at) < AROUND_S * 1000
      return around && values[players.length + i] == null
    })
    .slice(0, PLAYERS_A_TIME)
    .map((p) => p.id)
}

export async function importForPlayersAway(a: {
  admin: SupabaseClient
  redis: BackgroundRedis
  deadline: number
  now?: () => number
}): Promise<{ players: number; imported: number }> {
  const now = a.now ?? Date.now
  const { data, error } = await allRows<Player>((from, to) =>
    a.admin.from('profiles').select('id, created_at').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to)
  )
  if (error) throw new Error(`read players: ${error.message}`)

  let players = 0
  let imported = 0
  for (const userId of await playersDue(data, a.redis, now())) {
    if (now() > a.deadline) break
    if ((await a.redis.set(backgroundKey(userId), String(now()), { nx: true, ex: EACH_EVERY_S })) === null) continue
    try {
      if (!(await wantsNewGames(a.admin, userId))) continue
      players++
      for (const target of await targetsOf(a.admin, userId)) {
        imported += (await importAccountPlatform({ ...target, supabase: a.admin, redis: a.redis, userId, deadline: a.deadline, now, newOnly: true })).inserted
      }
    } catch (err) {
      console.error('[import] in the background:', err instanceof Error ? err.message : err)
    }
  }
  return { players, imported }
}

async function wantsNewGames(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.auth.admin.getUserById(userId)
  if (error || !data.user) throw new Error(`read the player's settings: ${error?.message ?? 'no such player'}`)
  return cleanStored(data.user.user_metadata?.prefs)?.prefs.import !== 'off'
}

async function targetsOf(admin: SupabaseClient, userId: string): Promise<{ platform: Platform; username: string; accountId?: string }[]> {
  if (linkedAccountsEnabled()) {
    return (await listAccounts(admin, userId)).map((x) => ({ platform: x.platform, username: x.username, accountId: x.id }))
  }
  const owners = await accountOwners(admin, userId)
  return PLATFORMS.flatMap((platform) => (owners[platform] ? [{ platform, username: owners[platform]! }] : []))
}
