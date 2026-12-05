import { HUMAN_SCORE_SELECT, rowToHumanScore } from '../maia/score-row'
import type { HumanScore } from '../maia/scores'

export const HUMAN_ORDER_MODEL = 'maia2-rapid'

export const HUMAN_SCORE_MIN_PLY = 10

export interface RootMoveScoreRow {
  game_id: string
  ply_number: number
  move_human_scores: unknown[] | unknown | null
}

export const ROOT_SCORE_MOVE_SELECT = `game_id, ply_number, games!inner(user_id), move_human_scores(${HUMAN_SCORE_SELECT})`

export interface ScoredPosition {
  id: string
  game_id: string
  root_ply: number
  best_move: string | null
}

export function rootScoreLookups(rows: ScoredPosition[]): { gameIds: string[]; plies: number[] } {
  const games = new Set<string>()
  const plies = new Set<number>()
  for (const r of rows) {
    if (r.root_ply < HUMAN_SCORE_MIN_PLY) continue
    games.add(r.game_id)
    plies.add(r.root_ply)
  }
  return { gameIds: Array.from(games), plies: Array.from(plies) }
}

export function rootScores(rows: ScoredPosition[], moves: RootMoveScoreRow[]): Map<string, HumanScore> {
  const at = new Map<string, HumanScore>()
  for (const m of moves) {
    const list = Array.isArray(m.move_human_scores) ? m.move_human_scores : m.move_human_scores ? [m.move_human_scores] : []
    for (const raw of list) {
      const s = rowToHumanScore(raw)
      if (s && s.model === HUMAN_ORDER_MODEL) at.set(`${m.game_id}:${m.ply_number}`, s)
    }
  }
  const out = new Map<string, HumanScore>()
  for (const r of rows) {
    if (r.root_ply < HUMAN_SCORE_MIN_PLY) continue
    const s = at.get(`${r.game_id}:${r.root_ply}`)
    if (s) out.set(r.id, s)
  }
  return out
}

export function heldMoveProbability(bestMove: string | null, score: HumanScore | undefined): number | null {
  if (!bestMove || !score) return null
  const held = bestMove.toLowerCase()
  if (score.bestUci !== null && score.bestUci === held) return score.pBest
  if (score.topUci === held) return score.pTop
  return null
}

export function rootSeverity(bestMove: string | null, score: HumanScore | undefined): number | null {
  const held = heldMoveProbability(bestMove, score)
  if (held === null || !score) return null
  return held - score.pPlayed
}

export function orderBySeverity<T extends { id: string }>(fresh: T[], severity: ReadonlyMap<string, number>): T[] {
  const known = fresh.filter(c => severity.has(c.id))
  const unknown = fresh.filter(c => !severity.has(c.id))
  return [...known.sort((a, b) => severity.get(b.id)! - severity.get(a.id)!), ...unknown]
}

export function severities(rows: ScoredPosition[], scores: ReadonlyMap<string, HumanScore>): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of rows) {
    const s = rootSeverity(r.best_move, scores.get(r.id))
    if (s !== null) out.set(r.id, s)
  }
  return out
}

export function heldProbabilities(rows: ScoredPosition[], scores: ReadonlyMap<string, HumanScore>): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of rows) {
    const p = heldMoveProbability(r.best_move, scores.get(r.id))
    if (p !== null) out.set(r.id, p)
  }
  return out
}

export function readPositions(
  rows: ScoredPosition[],
  results: { gameIds: string[]; plies: number[]; ok: boolean }[],
  tableAnswered = results.some(r => r.ok)
): Set<string> {
  const out = new Set<string>()
  for (const r of rows) {
    if (r.root_ply < HUMAN_SCORE_MIN_PLY) {
      if (tableAnswered) out.add(r.id)
      continue
    }
    if (results.some(q => q.ok && q.gameIds.includes(r.game_id) && q.plies.includes(r.root_ply))) out.add(r.id)
  }
  return out
}
