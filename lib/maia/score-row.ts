import type { Platform } from '../supabase/types'
import type { HumanScore } from './scores'

export type HumanScoreRow = {
  move_id: string
  model: string
  weights_sha: string
  elo_used: number
  elo_band: number
  platform: Platform
  rating_source: string
  p_played: number
  top_uci: string
  p_top: number
  best_uci: string | null
  p_best: number | null
  engine_label: string | null
  depth: number | null
  p_good?: number | null
  good_moves?: number | null
}

export const HUMAN_SCORE_COLUMNS = [
  'move_id',
  'model',
  'weights_sha',
  'elo_used',
  'elo_band',
  'platform',
  'rating_source',
  'p_played',
  'top_uci',
  'p_top',
  'best_uci',
  'p_best',
  'engine_label',
  'depth',
] as const

export const HUMAN_SCORE_SELECT = HUMAN_SCORE_COLUMNS.join(', ')

export const GOOD_MOVE_COLUMNS = ['p_good', 'good_moves'] as const
export const REVIEW_SCORE_SELECT = [...HUMAN_SCORE_COLUMNS, ...GOOD_MOVE_COLUMNS].join(', ')

export const HUMAN_SCORE_MODELS = ['maia2-rapid', 'maia2-blitz'] as const
export const HUMAN_SCORE_RATING_SOURCES = ['game_record'] as const

const PLATFORMS: readonly Platform[] = ['chess_com', 'lichess', 'upload']
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const SHA256 = /^[0-9a-f]{64}$/

const prob = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1

export function maiaEloBand(elo: number): number | null {
  if (!Number.isFinite(elo)) return null
  if (elo < 1100) return 0
  if (elo >= 2000) return 10
  return Math.floor(elo / 100) - 10
}

export function rowToHumanScore(row: unknown): HumanScore | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  if (typeof r.move_id !== 'string' || !r.move_id) return null
  if (typeof r.model !== 'string' || !(HUMAN_SCORE_MODELS as readonly string[]).includes(r.model)) return null
  if (typeof r.weights_sha !== 'string' || !SHA256.test(r.weights_sha)) return null
  if (typeof r.elo_used !== 'number' || !Number.isInteger(r.elo_used) || r.elo_used < 0 || r.elo_used > 4000) return null
  if (r.elo_band !== maiaEloBand(r.elo_used)) return null
  if (typeof r.platform !== 'string' || !PLATFORMS.includes(r.platform as Platform)) return null
  if (typeof r.rating_source !== 'string' || !(HUMAN_SCORE_RATING_SOURCES as readonly string[]).includes(r.rating_source)) return null
  if (!prob(r.p_played) || !prob(r.p_top) || r.p_played > r.p_top) return null
  if (typeof r.top_uci !== 'string' || !UCI.test(r.top_uci)) return null
  const base = {
    moveId: r.move_id,
    model: r.model,
    weightsSha: r.weights_sha,
    eloUsed: r.elo_used,
    eloBand: r.elo_band as number,
    platform: r.platform as Platform,
    ratingSource: r.rating_source,
    pPlayed: r.p_played,
    topUci: r.top_uci,
    pTop: r.p_top,
  }
  const read = 'p_good' in r || 'good_moves' in r
  const good = read ? { pGood: r.p_good as number | null, goodMoves: r.good_moves as number | null } : {}
  if (read && !(r.p_good === null && r.good_moves === null)) {
    if (!prob(r.p_good) || !prob(r.p_best) || r.p_good < r.p_best) return null
    if (typeof r.good_moves !== 'number' || !Number.isInteger(r.good_moves) || r.good_moves < 1 || r.good_moves > 5) return null
    if (r.good_moves === 1 && r.p_good !== r.p_best) return null
  }
  const none = r.best_uci === null && r.p_best === null && r.engine_label === null && r.depth === null
  if (none) return { ...base, bestUci: null, pBest: null, engineLabel: null, depth: null, ...good }
  if (typeof r.best_uci !== 'string' || !UCI.test(r.best_uci)) return null
  if (!prob(r.p_best) || r.p_best > r.p_top) return null
  if (typeof r.engine_label !== 'string' || !r.engine_label.trim()) return null
  if (typeof r.depth !== 'number' || !Number.isInteger(r.depth) || r.depth <= 0) return null
  return { ...base, bestUci: r.best_uci, pBest: r.p_best, engineLabel: r.engine_label, depth: r.depth, ...good }
}

export function humanScoreToRow(s: HumanScore): HumanScoreRow {
  return {
    move_id: s.moveId,
    model: s.model,
    weights_sha: s.weightsSha,
    elo_used: s.eloUsed,
    elo_band: s.eloBand,
    platform: s.platform,
    rating_source: s.ratingSource,
    p_played: s.pPlayed,
    top_uci: s.topUci,
    p_top: s.pTop,
    best_uci: s.bestUci,
    p_best: s.pBest,
    engine_label: s.engineLabel,
    depth: s.depth,
    ...(s.pGood !== undefined ? { p_good: s.pGood, good_moves: s.goodMoves ?? null } : {}),
  }
}
