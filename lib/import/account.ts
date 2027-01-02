import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchChessComWindow, type FetchWindow, type OnBatch, type TimeControlFilter, type WindowResult } from '@/lib/sync/chess-com'
import { isLinkId, linkId } from '@/lib/sync/chess-com-latest'
import { fetchLichessWindow } from '@/lib/sync/lichess'
import { OWNER_SAMPLE, ownerName } from '@/lib/sync/owner'
import { onAccount } from '@/lib/accounts/rules'
import { createServiceClient } from '@/lib/supabase/service'
import { GAME_LIST_COLUMNS, type LibraryGame } from '@/lib/games/read-accuracy'
import { importPlatform, type Bounds, type ImportGame, type ImportResult } from './run'

export type Platform = 'chess_com' | 'lichess'
export const PLATFORMS: readonly Platform[] = ['chess_com', 'lichess']

export interface ImportRedis {
  get(key: string): Promise<unknown>
  set(key: string, value: string, opts?: { ex?: number; nx?: boolean }): Promise<unknown>
  del(key: string): Promise<unknown>
}

export const floorKey = (userId: string, platform: Platform, accountId?: string) =>
  accountId ? `import:floor:${userId}:${platform}:${accountId}` : `import:floor:${userId}:${platform}`
const FLOOR_TTL_S = 100 * 86_400

export const IMPORT_EVERY_S = 3600
export const recentKey = (userId: string) => `import:recent:${userId}`

export const NEW_GAMES_EVERY_S = 30
export const newGamesKey = (userId: string) => `import:new:${userId}`

export const LAST_LOOK_EVERY_S = 600
export const lastLookKey = (username: string) => `import:last-look:${username.toLowerCase()}`

export const INSERT_CHUNK = 100

export class ImportWriteError extends Error {}

export function fetchWindowFor(platform: Platform, username: string) {
  return (w: FetchWindow, onBatch?: OnBatch<ImportGame>): Promise<WindowResult<ImportGame>> =>
    platform === 'chess_com' ? fetchChessComWindow(username, w, { onBatch }) : fetchLichessWindow(username, w, { onBatch })
}

export async function accountOwners(supabase: SupabaseClient, userId: string): Promise<Partial<Record<Platform, string>>> {
  const owners: Partial<Record<Platform, string>> = {}
  await Promise.all(PLATFORMS.map(async (platform) => {
    const { data, error } = await supabase
      .from('games')
      .select('pgn, platform, user_color')
      .eq('user_id', userId)
      .eq('platform', platform)
      .order('created_at', { ascending: true })
      .limit(OWNER_SAMPLE)
    if (error) throw new ImportWriteError(`read owner: ${error.message}`)
    const name = ownerName(Array.isArray(data) ? data : [], platform)
    if (name) owners[platform] = name
  }))
  return owners
}

export async function platformBounds(
  supabase: SupabaseClient,
  userId: string,
  platform: Platform,
  accountId?: string
): Promise<Bounds | null> {
  const edge = async (ascending: boolean): Promise<number | null> => {
    const { data, error } = await onAccount(
      supabase.from('games').select('played_at').eq('user_id', userId).eq('platform', platform),
      accountId
    )
      .not('played_at', 'is', null)
      .order('played_at', { ascending })
      .limit(1)
    if (error) throw new ImportWriteError(`read bounds: ${error.message}`)
    const at = Date.parse((data as Array<{ played_at: string }> | null)?.[0]?.played_at ?? '')
    return Number.isFinite(at) ? at : null
  }
  const [newest, oldest] = await Promise.all([edge(false), edge(true)])
  return newest === null || oldest === null ? null : { newest, oldest }
}

export function gameRow(userId: string, g: ImportGame, accountId?: string) {
  return {
    user_id: userId,
    ...(accountId ? { account_id: accountId } : {}),
    pgn: g.pgn,
    platform: g.platform,
    platform_game_id: g.platform_game_id,
    played_at: g.played_at,
    time_control: g.time_control,
    opening_name: g.opening_name,
    opening_eco: g.opening_eco,
    user_color: g.user_color,
    opponent_username: g.opponent_username,
    result: g.result,
    user_rating_at_time: g.user_rating_at_time,
    opponent_rating_at_time: g.opponent_rating_at_time,
    is_analyzed: false,
  }
}

export type OnStored = (rows: LibraryGame[]) => void

type SettledGame = Pick<ImportGame, 'platform' | 'platform_game_id' | 'played_at' | 'opponent_username' | 'pgn'>

interface StoredGame {
  id: string
  platform_game_id: string | null
  played_at: string
  opponent_username: string | null
}

export async function settleIds<G extends SettledGame>(
  admin: SupabaseClient,
  userId: string,
  games: G[],
  onStoredAs?: (id: string, storedId: string) => void
): Promise<G[]> {
  const ours = games.filter((g) => g.platform === 'chess_com')
  if (ours.length === 0) return games
  const { data, error } = await admin
    .from('games')
    .select('id, platform_game_id, played_at, opponent_username')
    .eq('user_id', userId)
    .eq('platform', 'chess_com')
    .in('played_at', ours.map((g) => g.played_at))
  if (error) throw new ImportWriteError(`read stored games: ${error.message}`)
  const key = (g: { played_at: string; opponent_username: string | null }) => `${Date.parse(g.played_at)} ${g.opponent_username?.toLowerCase()}`
  const stored = new Map(((Array.isArray(data) ? data : []) as StoredGame[]).map((s) => [key(s), s]))
  const left: G[] = []
  for (const g of games) {
    const s = g.platform === 'chess_com' ? stored.get(key(g)) : undefined
    if (s && isLinkId(g.platform_game_id) && s.platform_game_id && s.platform_game_id !== g.platform_game_id) {
      onStoredAs?.(g.platform_game_id, s.platform_game_id)
      continue
    }
    if (s && isLinkId(s.platform_game_id) && !isLinkId(g.platform_game_id) && linkId(g.pgn) === s.platform_game_id) {
      const { error: renamed } = await admin.from('games').update({ platform_game_id: g.platform_game_id }).eq('id', s.id).eq('user_id', userId)
      if (renamed) throw new ImportWriteError(`name a stored game: ${renamed.message}`)
    }
    left.push(g)
  }
  return left
}

export async function storedIdsFor(admin: SupabaseClient, userId: string, games: readonly SettledGame[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>()
  for (let i = 0; i < games.length; i += INSERT_CHUNK) await settleIds(admin, userId, games.slice(i, i + INSERT_CHUNK), (from, to) => ids.set(from, to))
  return ids
}

export async function insertNewGames(
  userId: string,
  games: ImportGame[],
  accountId?: string,
  onStored?: OnStored
): Promise<number> {
  let inserted = 0
  for (let i = 0; i < games.length; i += INSERT_CHUNK) {
    const run = await settleIds(createServiceClient(), userId, games.slice(i, i + INSERT_CHUNK))
    if (run.length === 0) continue
    const { data, error } = await createServiceClient()
      .from('games')
      .upsert(run.map((g) => gameRow(userId, g, accountId)), {
        onConflict: 'platform,platform_game_id,user_id',
        ignoreDuplicates: true,
      })
      .select(onStored ? GAME_LIST_COLUMNS : 'id')
    if (error) throw new ImportWriteError(`insert games: ${error.message}`)
    const rows = (Array.isArray(data) ? data : []) as unknown as LibraryGame[]
    inserted += rows.length
    if (rows.length > 0) onStored?.(rows)
  }
  return inserted
}

export interface AccountImportArgs {
  supabase: SupabaseClient
  redis: ImportRedis
  userId: string
  platform: Platform
  username: string
  accountId?: string
  deadline: number
  now?: () => number
  fetchWindow?: (w: FetchWindow, onBatch?: OnBatch<ImportGame>) => Promise<WindowResult<ImportGame>>
  onStored?: OnStored
  newOnly?: boolean
  closely?: boolean
}

async function mayLookLast(redis: ImportRedis, username: string): Promise<boolean> {
  try {
    return (await redis.set(lastLookKey(username), '1', { nx: true, ex: LAST_LOOK_EVERY_S })) !== null
  } catch {
    return false
  }
}

export async function importAccountPlatform(a: AccountImportArgs): Promise<ImportResult> {
  const key = floorKey(a.userId, a.platform, a.accountId)
  return importPlatform({
    fetchWindow: a.fetchWindow ?? fetchWindowFor(a.platform, a.username),
    bounds: () => platformBounds(a.supabase, a.userId, a.platform, a.accountId),
    insert: (games) => insertNewGames(a.userId, games, a.accountId, a.onStored),
    newOnly: a.newOnly,
    closely: a.closely ? { lastLook: () => mayLookLast(a.redis, a.username) } : undefined,
    floorReached: async () => {
      try {
        return (await a.redis.get(key)) !== null
      } catch {
        return false
      }
    },
    markFloorReached: async () => {
      try {
        await a.redis.set(key, '1', { ex: FLOOR_TTL_S })
      } catch (err) {
        console.error('[import] floor marker not written:', err)
      }
    },
    now: a.now ?? Date.now,
    deadline: a.deadline,
  })
}

export async function fetchOlder(
  a: AccountImportArgs & { needed: number; filter: TimeControlFilter }
): Promise<{ inserted: number; complete: boolean }> {
  const bounds = await platformBounds(a.supabase, a.userId, a.platform, a.accountId)
  const { games, complete } = await (a.fetchWindow ?? fetchWindowFor(a.platform, a.username))({
    after: null,
    before: bounds ? bounds.oldest : null,
    order: 'desc',
    max: a.needed,
    deadline: a.deadline,
    filter: a.filter,
  })
  return { inserted: await insertNewGames(a.userId, games, a.accountId, a.onStored), complete }
}

export interface ReportGame {
  id: string
  user_rating_at_time: number | null
  is_analyzed: boolean | null
}

export async function analysedUpTo(supabase: SupabaseClient, userId: string, platform: Platform, accountId?: string): Promise<string | null> {
  const { data, error } = await onAccount(
    supabase.from('games').select('played_at').eq('user_id', userId).eq('platform', platform),
    accountId
  )
    .eq('is_analyzed', true)
    .not('played_at', 'is', null)
    .order('played_at', { ascending: false })
    .limit(1)
  if (error) throw new ImportWriteError(`read newest analysed: ${error.message}`)
  return (data as Array<{ played_at: string }> | null)?.[0]?.played_at ?? null
}

interface GameQuery<Q> {
  eq(column: string, value: boolean): Q
  lt(column: string, value: string): Q
  order(column: string, options: { ascending: boolean }): Q
}

export function takenByReport<Q extends GameQuery<Q>>(games: Q, older: boolean, upTo: string | null): Q {
  let query = games
  if (older) query = query.eq('is_analyzed', false)
  if (older && upTo) query = query.lt('played_at', upTo)
  return query.order('played_at', { ascending: false })
}

export async function reportGames(
  a: Pick<AccountImportArgs, 'supabase' | 'userId' | 'platform' | 'accountId'> & { batchSize: number; older?: boolean }
): Promise<ReportGame[]> {
  const older = a.older === true
  const upTo = older ? await analysedUpTo(a.supabase, a.userId, a.platform, a.accountId) : null
  const games = onAccount(
    a.supabase.from('games').select('id, user_rating_at_time, is_analyzed').eq('user_id', a.userId).eq('platform', a.platform),
    a.accountId
  )
  const { data, error } = await takenByReport(games, older, upTo).limit(a.batchSize)
  if (error) throw new ImportWriteError(`read the report's games: ${error.message}`)
  return (data ?? []) as ReportGame[]
}
