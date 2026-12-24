import type { FinalBoard } from '@/lib/analyze/wall'
import type { Color, Result } from '@/lib/supabase/types'

export interface StoredBatchGame {
  opponent: string | null
  result: Result | null
  playedAt: string | null
  timeControl: string | null
  color: Color | null
  pgn: string
}

export interface BatchGame extends StoredBatchGame {
  ending: string | null
  final: FinalBoard | null
}

export const batchGamesKey = (jobId: string) => `job:${jobId}:games`

export const batchGameIdsKey = (jobId: string) => `job:${jobId}:game-ids`

export const BATCH_GAMES_TTL_S = 3600

const KEPT_HEADERS = /^\[(?:SetUp|FEN|Termination) ".*"\]$/gm

export function slimPgn(pgn: string): string {
  const headers = pgn.match(KEPT_HEADERS) ?? []
  const moves = pgn
    .replace(/^\[.*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.\.\.|\$\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return [...headers, '', moves].join('\n').trim()
}

export function storedBatchGame(g: {
  pgn: string
  opponent_username: string | null
  result: Result | null
  played_at: string | null
  time_control: string | null
  user_color: Color | null
}): StoredBatchGame {
  return {
    opponent: g.opponent_username,
    result: g.result,
    playedAt: g.played_at,
    timeControl: g.time_control,
    color: g.user_color,
    pgn: slimPgn(g.pgn),
  }
}

export function gamesForCount(games: BatchGame[] | null, workerTotal: number | null): BatchGame[] | null {
  if (!games || games.length === 0) return null
  return workerTotal === null || workerTotal === games.length ? games : null
}

export function gridOf(count: number): { cols: number; rows: number } {
  const rows = Math.max(1, Math.ceil(Math.sqrt(count)))
  return { rows, cols: Math.max(1, Math.ceil(count / rows)) }
}
