import type { SupabaseClient } from '@supabase/supabase-js'
import { ownedPositions } from '../training/positions-db'
import type { CourseMove } from './course'

export interface TryRows {
  row: CourseMove
  previous: CourseMove | undefined
  color: 'white' | 'black'
  trained: boolean
}

async function asked(userId: string, gameId: string, ply: number): Promise<boolean> {
  try {
    const { data, error } = await ownedPositions<{ id: string }>(userId, 'id').eq('game_id', gameId).eq('root_ply', ply).maybeSingle()
    return Boolean(error || data)
  } catch {
    return true
  }
}

export async function readTryRows(supabase: Pick<SupabaseClient, 'from'>, userId: string, gameId: string, ply: number): Promise<TryRows | null | 'failed'> {
  const game = await supabase.from('games').select('id, user_color').eq('id', gameId).eq('user_id', userId).maybeSingle()
  if (game.error) return 'failed'
  const color = (game.data as { user_color: 'white' | 'black' | null } | null)?.user_color
  if (!color) return null
  const [rows, trained] = await Promise.all([
    supabase
      .from('moves')
      .select('game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after')
      .eq('game_id', gameId)
      .in('ply_number', [ply - 1, ply]),
    asked(userId, gameId, ply),
  ])
  if (rows.error) return 'failed'
  const number = (v: unknown) => (v === null ? null : Number(v))
  const byPly = new Map(((rows.data ?? []) as CourseMove[]).map(m => [m.ply_number, { ...m, eval_before: number(m.eval_before), eval_after: number(m.eval_after) }]))
  const row = byPly.get(ply)
  return row ? { row, previous: byPly.get(ply - 1), color, trained } : null
}
