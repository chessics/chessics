import type { SupabaseClient } from '@supabase/supabase-js'
import { MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { NO_ACCOUNT } from './rules'

export interface AccountBatch {
  id: string
  generated_at: string
  game_ids: string[] | null
  overall_accuracy: number | null
  game_count: number | null
}

type BatchList = { data: AccountBatch[]; error: { message: string } | null }

export async function listBatchReports(supabase: SupabaseClient, userId: string): Promise<BatchList> {
  const { data, error } = await supabase
    .from('batch_reports')
    .select('id, generated_at, overall_accuracy, game_count, game_ids')
    .eq('user_id', userId)
    .order('generated_at', { ascending: false })
  return { data: error ? [] : ((data ?? []) as AccountBatch[]), error }
}

export async function batchReportsForAccount(
  supabase: SupabaseClient,
  userId: string,
  accountId: string | null,
  listRead: PromiseLike<BatchList> = listBatchReports(supabase, userId),
  knownGames?: PromiseLike<ReadonlyMap<string, { account_id?: string | null }>>
): Promise<BatchList> {
  if (accountId === null || accountId === NO_ACCOUNT) return { data: [], error: null }
  const { data: rows, error } = await listRead
  if (error) return { data: [], error }
  const known = await knownGames
  const mine = new Set<string>()
  const firsts = Array.from(new Set(rows.map((r) => r.game_ids?.[0]).filter((g): g is string => !!g))).filter((id) => {
    const owner = known?.get(id)?.account_id
    if (owner === accountId) mine.add(id)
    return owner === undefined
  })
  const chunks: string[][] = []
  for (let i = 0; i < firsts.length; i += MAX_IDS_PER_REQUEST) chunks.push(firsts.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map((chunk) => supabase.from('games').select('id').eq('account_id', accountId).in('id', chunk)),
  )
  for (const { data, error: gamesError } of reads) {
    if (gamesError) return { data: [], error: gamesError }
    for (const g of data ?? []) mine.add(g.id as string)
  }
  return {
    data: rows
      .filter((r) => r.game_ids?.[0] && mine.has(r.game_ids[0])),
    error: null,
  }
}
