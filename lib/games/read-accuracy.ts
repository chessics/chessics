import type { SupabaseClient } from '@supabase/supabase-js'
import { MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { batchReportsForAccount } from '@/lib/accounts/batches'
import { withAccuracy, type AccuracyEmbed, type GameAccuracy } from './accuracy'

export const GAME_LIST_COLUMNS = 'id, user_id, platform, platform_game_id, played_at, time_control, opening_name, '
  + 'opening_eco, user_color, opponent_username, result, user_rating_at_time, opponent_rating_at_time, is_analyzed, created_at'

export function gamesWithAccuracy(db: SupabaseClient, columns: 'all' | 'list' | 'id') {
  const fields = columns === 'all' ? '*' : columns === 'list' ? GAME_LIST_COLUMNS : 'id'
  return db.from('games').select(`${fields}, game_analyses(id, overall_accuracy, created_at), moves(ply_number)`)
    .or('eval_before.neq.0,eval_after.neq.0', { referencedTable: 'moves' })
    .limit(1, { referencedTable: 'moves' })
}

export async function readGamesWithAccuracy<T extends AccuracyEmbed & { id: string }>(
  db: SupabaseClient, gameIds: readonly string[], columns: 'all' | 'list' | 'id',
): Promise<T[]> {
  const ids = Array.from(new Set(gameIds))
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map((chunk) => gamesWithAccuracy(db, columns).in('id', chunk).returns<T[]>()),
  )
  return reads.flatMap(({ data, error }) => (error ? [] : data ?? []))
}

export async function readGameAccuracies(db: SupabaseClient, gameIds: readonly string[]) {
  const scores = new Map<string, GameAccuracy>()
  for (const row of await readGamesWithAccuracy(db, gameIds, 'id')) scores.set(row.id, withAccuracy(row))
  return scores
}

export function verifiedDelta(current: number | null, previous: number | null,
  storedCurrent: number | null, storedPrevious: number | null, storedDelta: number | null) {
  if (current === null || previous === null || storedCurrent === null || storedPrevious === null || storedDelta === null) return null
  if (Math.round((storedCurrent - storedPrevious) * 10) / 10 !== storedDelta) return null
  return Math.round((current - previous) * 10) / 10
}

export async function previousReport(db: SupabaseClient, userId: string, accountId: string | null, before: string) {
  if (accountId) {
    const { data, error } = await batchReportsForAccount(db, userId, accountId)
    return error ? null : data.find(r => r.generated_at < before) ?? null
  }
  const { data } = await db.from('batch_reports').select('generated_at, overall_accuracy, game_ids')
    .eq('user_id', userId).lt('generated_at', before).order('generated_at', { ascending: false }).limit(1)
    .maybeSingle<{ generated_at: string; overall_accuracy: number | null; game_ids: string[] | null }>()
  return data
}
