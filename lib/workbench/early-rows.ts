import type { SupabaseClient } from '@supabase/supabase-js'
import type { OneOrMany } from '@/lib/supabase/embed'
import type { Game } from '@/lib/supabase/types'
import { gamesWithAccuracy } from '@/lib/games/read-accuracy'
import type { AccuracyEmbed } from '@/lib/games/accuracy'
import { SUPABASE_MAX_ROWS } from '@/lib/supabase/row-cap'

export type ReportGame = Pick<Game, 'id' | 'result' | 'played_at' | 'opponent_username' | 'user_color'> & {
  is_analyzed: boolean | null
  account_id?: string | null
  game_analyses?: OneOrMany<{ id: string }>
}
export type ScoredGame = ReportGame & AccuracyEmbed
export interface AnalysisRow { id: string; game_id: string }
type ByGame<T> = Map<string, T>

const byGame = <T>(read: PromiseLike<{ data: T[] | null; error: unknown }>, key: (row: T) => string): Promise<ByGame<T>> =>
  Promise.resolve(read).then(
    ({ data, error }) => new Map(error ? [] : (data ?? []).map((row) => [key(row), row])),
    () => new Map(),
  )

export function startScoredGames(supabase: SupabaseClient, userId: string, withAccount: boolean): Promise<ByGame<ScoredGame>> {
  return byGame(
    gamesWithAccuracy(supabase, 'recount', withAccount)
      .eq('user_id', userId)
      .eq('is_analyzed', true)
      .order('played_at', { ascending: false })
      .order('id', { ascending: true })
      .limit(SUPABASE_MAX_ROWS)
      .returns<ScoredGame[]>(),
    (g) => g.id,
  )
}

export function startAnalyses(supabase: SupabaseClient, userId: string): Promise<ByGame<AnalysisRow>> {
  return byGame(
    supabase
      .from('game_analyses')
      .select('id, game_id, games!inner()')
      .eq('games.user_id', userId)
      .order('created_at', { ascending: false })
      .limit(SUPABASE_MAX_ROWS)
      .returns<AnalysisRow[]>(),
    (a) => a.game_id,
  )
}

export function rowsFor<T>(rows: ReadonlyMap<string, T>, ids: readonly string[]): T[] | null {
  const out: T[] = []
  for (const id of Array.from(new Set(ids))) {
    const row = rows.get(id)
    if (!row) return null
    out.push(row)
  }
  return out
}
