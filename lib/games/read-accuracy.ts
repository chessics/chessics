import type { SupabaseClient } from '@supabase/supabase-js'
import { MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { batchReportsForAccount } from '@/lib/accounts/batches'
import { withAccuracy, type AccuracyEmbed, type GameAccuracy } from './accuracy'

export function gamesWithAccuracy(db: SupabaseClient, fullGames: boolean) {
  const fields = fullGames ? '*' : 'id'
  return db.from('games').select(`${fields}, game_analyses(id, overall_accuracy, created_at), moves(ply_number)`)
    .or('eval_before.neq.0,eval_after.neq.0', { referencedTable: 'moves' })
    .limit(1, { referencedTable: 'moves' })
}

export async function readGameAccuracies(db: SupabaseClient, gameIds: readonly string[]) {
  const ids = Array.from(new Set(gameIds))
  const scores = new Map<string, GameAccuracy>()
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map((chunk) => gamesWithAccuracy(db, false).in('id', chunk).returns<(AccuracyEmbed & { id: string })[]>()),
  )
  for (const { data, error } of reads) if (!error) for (const row of data ?? []) scores.set(row.id, withAccuracy(row))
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
