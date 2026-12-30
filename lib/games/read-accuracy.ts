import { type OneOrMany } from '@/lib/supabase/embed'
import type { Game } from '@/lib/supabase/types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { userNameFromGames, type GameForName } from '@/lib/sync/user-from-games'
import { withAccuracy, type AccuracyEmbed, type GameAccuracy } from './accuracy'

const listFields = [
  'id', 'platform', 'played_at', 'time_control', 'opening_name',
  'user_color', 'opponent_username', 'opponent_rating_at_time', 'result', 'is_analyzed',
] as const
export type LibraryGame = Pick<Game, typeof listFields[number]>
export const GAME_LIST_COLUMNS = listFields.join(', ')

const reportFields = [
  'id', 'platform', 'played_at', 'user_color', 'opponent_username', 'result', 'user_rating_at_time', 'account_id', 'opening_name',
] as const
interface ReportAnalysis {
  id?: string
  created_at?: string
  overall_accuracy: number | string | null
  causal_chains?: { root_move_ply: number; terminal_blunder_ply: number }[] | null
}
export type ReportGameRow = Pick<Game, Exclude<typeof reportFields[number], 'account_id'>> &
  Pick<AccuracyEmbed, 'moves'> & { account_id?: string | null; game_analyses?: OneOrMany<ReportAnalysis> }
export const REPORT_GAME_COLUMNS = reportFields.join(', ')

type Columns = 'report' | 'list' | 'id' | 'recount'
const FIELDS: Record<Columns, string> = {
  report: REPORT_GAME_COLUMNS, list: GAME_LIST_COLUMNS, id: 'id',
  recount: 'id, result, played_at, opponent_username, user_color, is_analyzed',
}
export function gamesWithAccuracy(db: SupabaseClient, columns: Columns, withAccount = false) {
  const fields = withAccount ? `${FIELDS[columns]}, account_id` : FIELDS[columns]
  const analysis = columns === 'list' ? 'overall_accuracy'
    : columns === 'report' ? 'id, overall_accuracy, created_at, causal_chains(root_move_ply, terminal_blunder_ply)'
      : 'id, overall_accuracy, created_at'
  return db.from('games').select(`${fields}, game_analyses(${analysis}), moves(ply_number)`)
    .or('eval_before.neq.0,eval_after.neq.0', { referencedTable: 'moves' })
    .limit(1, { referencedTable: 'moves' })
}

export async function readGamesWithAccuracy<T extends AccuracyEmbed & { id: string }>(
  db: SupabaseClient, gameIds: readonly string[], columns: Columns,
): Promise<T[]> {
  const ids = Array.from(new Set(gameIds))
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map((chunk) => gamesWithAccuracy(db, columns).in('id', chunk).returns<T[]>()),
  )
  return reads.flatMap(({ data, error }) => (error ? [] : data ?? []))
}

export async function readGameAccuracies(db: SupabaseClient, gameIds: readonly string[], known?: ReadonlyMap<string, AccuracyEmbed>) {
  const scores = new Map<string, GameAccuracy>()
  const missing: string[] = []
  for (const id of gameIds) {
    const row = known?.get(id)
    if (row) scores.set(id, withAccuracy(row))
    else missing.push(id)
  }
  for (const row of await readGamesWithAccuracy(db, missing, 'id')) scores.set(row.id, withAccuracy(row))
  return scores
}

export function verifiedDelta(current: number | null, previous: number | null,
  storedCurrent: number | null, storedPrevious: number | null, storedDelta: number | null) {
  if (current === null || previous === null || storedCurrent === null || storedPrevious === null || storedDelta === null) return null
  if (Math.round((storedCurrent - storedPrevious) * 10) / 10 !== storedDelta) return null
  return Math.round((current - previous) * 10) / 10
}

export async function readNameFromGames(db: SupabaseClient, gameIds: readonly string[]) {
  const read = async (ids: readonly string[]) => {
    const { data } = await db.from('games').select('id, pgn, platform, user_color').in('id', [...ids]).returns<(GameForName & { id: string })[]>()
    const byId = new Map((data ?? []).map(g => [g.id, g]))
    return userNameFromGames(ids.flatMap(id => byId.get(id) ?? []))
  }
  const named = gameIds.length ? await read(gameIds.slice(0, 3)) : null
  if (named || gameIds.length <= 3) return named
  for (let i = 3; i < gameIds.length; i += MAX_IDS_PER_REQUEST) {
    const more = await read(gameIds.slice(i, i + MAX_IDS_PER_REQUEST))
    if (more) return more
  }
  return null
}

type PreviousReport = { generated_at: string; overall_accuracy: number | null; game_ids: string[] | null }

export function startReportHistory(db: SupabaseClient, userId: string) {
  const list = Promise.resolve(db.from('batch_reports').select('generated_at, overall_accuracy, game_ids')
    .eq('user_id', userId).order('generated_at', { ascending: false }))
    .then(({ data, error }) => (error ? null : (data ?? []) as PreviousReport[]))
  list.catch(() => undefined)
  return function previousReport(before: string, accountId: Promise<string | null>): Promise<PreviousReport | null> {
    const earlier = list.then(rows => rows?.filter(r => r.generated_at < before) ?? null)
    const owners = earlier.then(async rows => {
      const firsts = Array.from(new Set((rows ?? []).flatMap(r => r.game_ids?.[0] ?? [])))
      const chunks: string[][] = []
      for (let i = 0; i < firsts.length; i += MAX_IDS_PER_REQUEST) chunks.push(firsts.slice(i, i + MAX_IDS_PER_REQUEST))
      const reads = await Promise.all(chunks.map(chunk => db.from('games').select('id, account_id').in('id', chunk)))
      if (reads.some(r => r.error)) return null
      return new Map(reads.flatMap(r => (r.data ?? []) as { id: string; account_id: string | null }[]).map(g => [g.id, g.account_id]))
    })
    return Promise.all([earlier, accountId, owners]).then(([rows, account, owned]) => {
      if (!rows) return null
      if (!account) return rows[0] ?? null
      return owned && (rows.find(r => r.game_ids?.[0] && owned.get(r.game_ids[0]) === account) ?? null)
    })
  }
}
