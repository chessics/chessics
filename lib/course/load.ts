import type { SupabaseClient } from '@supabase/supabase-js'
import { onAccount } from '@/lib/accounts/rules'
import { isBulletGame, type HomeGame } from '@/lib/home/summary'
import { allRows, MAX_IDS_PER_REQUEST } from '@/lib/supabase/row-cap'
import { one, type OneOrMany } from '@/lib/supabase/embed'
import type { CourseGame, CourseMove } from './course'

type GameRow = CourseGame & Pick<HomeGame, 'platform' | 'time_control' | 'is_analyzed'> & { game_analyses?: OneOrMany<{ created_at: string | null }> }

export interface CourseRows {
  games: CourseGame[]
  moves: CourseMove[]
}

const GAME_COLUMNS = 'id, platform, played_at, time_control, user_color, opponent_username, result, is_analyzed, game_analyses(created_at)'
const MOVE_COLUMNS = 'game_id, ply_number, san, fen_before, fen_after, eval_before, eval_after, classification'

export async function readCourse(args: {
  supabase: SupabaseClient
  userId: string
  accountId: string | null | undefined
}): Promise<CourseRows | null> {
  const { supabase, userId, accountId } = args
  const gamesRead = await allRows<GameRow>((a, b) =>
    onAccount(supabase.from('games').select(GAME_COLUMNS).eq('user_id', userId), accountId)
      .eq('is_analyzed', true)
      .order('played_at', { ascending: true })
      .order('id', { ascending: true })
      .range(a, b)
  )
  if (gamesRead.error) {
    console.error('[course] games:', gamesRead.error.message)
    return null
  }
  const games = gamesRead.data.filter(g => g.is_analyzed && g.user_color && !isBulletGame(g as unknown as HomeGame))
  const ids = games.map(g => g.id)
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += MAX_IDS_PER_REQUEST) chunks.push(ids.slice(i, i + MAX_IDS_PER_REQUEST))
  const reads = await Promise.all(
    chunks.map(chunk =>
      allRows<CourseMove>((a, b) =>
        supabase
          .from('moves')
          .select(MOVE_COLUMNS)
          .in('game_id', chunk)
          .order('game_id', { ascending: true })
          .order('ply_number', { ascending: true })
          .order('id', { ascending: true })
          .range(a, b)
      )
    )
  )
  const failed = reads.find(r => r.error)
  if (failed?.error) {
    console.error('[course] moves:', failed.error.message)
    return null
  }
  const moves = reads.flatMap(r => r.data).map(m => ({
    game_id: m.game_id,
    ply_number: m.ply_number,
    san: m.san,
    fen_before: m.fen_before,
    fen_after: m.fen_after,
    eval_before: m.eval_before === null ? null : Number(m.eval_before),
    eval_after: m.eval_after === null ? null : Number(m.eval_after),
    classification: typeof m.classification === 'string' ? m.classification : null,
  }))
  return {
    games: games.map(g => ({
      id: g.id,
      user_color: g.user_color,
      result: g.result,
      played_at: g.played_at,
      opponent_username: g.opponent_username ?? null,
      analysed_at: one(g.game_analyses)?.created_at ?? null,
    })),
    moves,
  }
}
