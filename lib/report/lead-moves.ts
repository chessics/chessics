import type { SupabaseClient } from '@supabase/supabase-js'
import type { CourseMove } from '@/lib/course/course'
import type { InstanceFacts } from '@/lib/diagnosis/finding'
import { gamePlyQueries, MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'

export function leadPlies(leads: readonly Pick<InstanceFacts, 'gameId' | 'rootPly'>[]): { gameId: string; ply: number }[] {
  return leads.flatMap((i) => [
    { gameId: i.gameId, ply: i.rootPly - 1 },
    { gameId: i.gameId, ply: i.rootPly },
    { gameId: i.gameId, ply: i.rootPly + 1 },
  ])
}

export const LEAD_MOVE_COLUMNS = 'game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after'

interface Raw {
  game_id: string
  ply_number: number
  san: string
  fen_before: string
  fen_after: string
  eval_before: number | string | null
  eval_after: number | string | null
}
const num = (v: number | string | null): number | null => (v === null || !Number.isFinite(Number(v)) ? null : Number(v))

export async function loadLeadPgns(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the server and the service clients differ only in generics
  supabase: SupabaseClient<any, any, any>,
  leads: readonly Pick<InstanceFacts, 'gameId'>[]
): Promise<Map<string, string | null>> {
  const ids = Array.from(new Set(leads.map((l) => l.gameId)))
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  try {
    const reads = await Promise.all(chunks.map((chunk) => supabase.from('games').select('id, pgn').in('id', chunk)))
    return new Map(reads.flatMap((r) => (r.data ?? []) as { id: string; pgn: string | null }[]).map((g) => [g.id, g.pgn]))
  } catch {
    return new Map()
  }
}

export async function loadLeadMoves(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the server and the service clients differ only in generics
  supabase: SupabaseClient<any, any, any>,
  leads: readonly Pick<InstanceFacts, 'gameId' | 'rootPly'>[]
): Promise<CourseMove[] | null> {
  if (leads.length === 0) return []
  const pairs = leadPlies(leads).filter((p) => p.ply >= 1)
  const want = new Set(pairs.map((p) => `${p.gameId}:${p.ply}`))
  try {
    const reads = await Promise.all(
      gamePlyQueries(pairs).map((q) =>
        supabase.from('moves').select(LEAD_MOVE_COLUMNS).in('game_id', q.gameIds).in('ply_number', q.plies)
      )
    )
    if (reads.some((r) => r.error)) return null
    return (reads.flatMap((r) => r.data ?? []) as Raw[])
      .filter((m) => want.has(`${m.game_id}:${m.ply_number}`))
      .map((m) => ({ ...m, eval_before: num(m.eval_before), eval_after: num(m.eval_after) }))
  } catch {
    return null
  }
}
