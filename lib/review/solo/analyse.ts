import { Chess } from 'chess.js'
import type { GameReviewProps } from '@/components/workbench/GameReviewClient'
import type { BetterMove } from '@/lib/review/better-move'
import { legalUci } from '@/lib/training/grading'
import type { Found } from '@/lib/engine/uci'
import { gradeMove, isFault, STUDY_INACCURACY } from '../grades'
import { winChance } from '../win-chance'
import { accuracyOf } from './accuracy'
import { findSlides, storedGrade } from './chains'
import type { SoloGame } from './games'

const MATE_CP = 10_000
export const FIRST = { depth: 14, movetimeMs: 900 }
export const AGAIN = { depth: 18, movetimeMs: 2500 }
export const MOST_AGAIN = 24
export const AGAIN_BUDGET_MS = 12_000

export interface Step { ply: number; san: string; from: string; to: string; fen_before: string; fen_after: string }
type Search = (fen: string, how: { depth: number; movetimeMs: number }) => Promise<Found | null>
interface Scored { cp: number; best: string | null; line: string[]; depth: number }

export function stepsOf(pgn: string): Step[] {
  const game = new Chess()
  game.loadPgn(pgn)
  return game.history({ verbose: true }).map((m, i) => ({ ply: i + 1, san: m.san, from: m.from, to: m.to, fen_before: m.before, fen_after: m.after }))
}

function overAt(fen: string): Scored | null {
  const board = new Chess(fen)
  if (board.isCheckmate()) return { cp: board.turn() === 'w' ? -MATE_CP : MATE_CP, best: null, line: [], depth: 99 }
  return board.isStalemate() || board.isInsufficientMaterial() ? { cp: 0, best: null, line: [], depth: 99 } : null
}

function scoreOf(found: Found | null): Scored | null {
  if (!found) return null
  const cp = found.mate !== null ? (found.mate > 0 ? MATE_CP : -MATE_CP) : found.centipawns
  return cp === null ? null : { cp, best: found.continuationArr[0] ?? null, line: found.continuationArr, depth: found.depth }
}

export interface SoloReview {
  props: Pick<GameReviewProps, 'game' | 'moves' | 'analysis' | 'causalChains' | 'engineChoices'>
  better: (ply: number) => Promise<BetterMove>
}

export interface Progress {
  scores: number[]
  again: boolean
}

export async function reviewGame(solo: SoloGame, search: Search, { lanes = 1, onProgress, now = Date.now, stopped = () => false }: {
  lanes?: number
  onProgress?: (p: Progress) => void
  now?: () => number
  stopped?: () => boolean
} = {}): Promise<SoloReview> {
  const steps = stepsOf(solo.pgn)
  if (!steps.length) throw new Error('no_moves')
  const fens = [steps[0].fen_before, ...steps.map(s => s.fen_after)]
  const scored = new Map<string, Scored>()
  let shown = 0
  const tell = (again = false) => {
    while (shown < steps.length && scored.has(steps[shown].fen_after)) shown++
    onProgress?.({ scores: steps.slice(0, shown).map(s => scored.get(s.fen_after)!.cp), again })
  }
  const run = async (queue: string[], how: typeof FIRST, take: (fen: string, found: Scored | null) => void, until = Infinity) => {
    let next = 0
    const lane = async () => {
      while (next < queue.length && now() < until) {
        if (stopped()) throw new Error('stopped')
        const fen = queue[next++]
        take(fen, overAt(fen) ?? scoreOf(await search(fen, how)))
      }
    }
    await Promise.all(Array.from({ length: Math.min(lanes, queue.length) }, lane))
  }

  await run(Array.from(new Set(fens)), FIRST, (fen, found) => {
    if (!found) throw new Error('engine_failed')
    scored.set(fen, found)
    tell()
  })

  const cost = (s: Step) => {
    const side = s.ply % 2 === 1 ? 1 : -1
    return winChance(side * scored.get(s.fen_before)!.cp) - winChance(side * scored.get(s.fen_after)!.cp)
  }
  const doubtful = steps
    .filter(s => cost(s) >= STUDY_INACCURACY - 1 || isFault(gradeMove({ ply_number: s.ply, san: s.san, eval_before: scored.get(s.fen_before)!.cp, eval_after: scored.get(s.fen_after)!.cp, classification: null })))
    .sort((a, b) => cost(b) - cost(a))
  const again = Array.from(new Set(doubtful.flatMap(s => [s.fen_before, s.fen_after]))).filter(fen => scored.get(fen)!.depth < AGAIN.depth).slice(0, MOST_AGAIN)
  if (again.length) {
    tell(true)
    await run(again, AGAIN, (fen, found) => { if (found && found.depth >= scored.get(fen)!.depth) scored.set(fen, found); tell(true) }, now() + AGAIN_BUDGET_MS)
  }

  const played = (s: Step) => {
    const best = scored.get(s.fen_before)!.best
    return best !== null && best.slice(0, 4) === s.from + s.to && (best.length < 5 || s.san.includes(`=${best[4].toUpperCase()}`))
  }
  const moves = steps.map(s => {
    const before = scored.get(s.fen_before)!.cp
    const after = scored.get(s.fen_after)!.cp
    const side = s.ply % 2 === 1 ? 1 : -1
    return {
      id: `move-${s.ply}`, game_id: 'solo', ply_number: s.ply, san: s.san, fen_before: s.fen_before, fen_after: s.fen_after,
      eval_before: before, eval_after: after, eval_delta: side * (before - after), classification: storedGrade(side * before, side * after),
      causal_chain_id: null, is_key_moment: false,
    }
  })
  const accuracy = (from?: number, to?: number) => accuracyOf(moves, solo.color, from, to)
  return {
    props: {
      game: {
        id: solo.site ? `${solo.site} ${solo.id}` : 'pasted', user_id: '', pgn: solo.pgn, platform: solo.site ?? 'upload', platform_game_id: solo.id,
        played_at: solo.playedAt, time_control: solo.timeControl, opening_name: solo.opening, opening_eco: null, user_color: solo.color,
        opponent_username: solo.opponent, result: solo.result, user_rating_at_time: solo.rating, opponent_rating_at_time: solo.opponentRating,
        is_analyzed: true, created_at: solo.playedAt ?? '',
      },
      moves,
      analysis: {
        id: 'solo', game_id: 'solo', user_id: '', overall_accuracy: accuracy(),
        opening_accuracy: accuracy(1, 30), middlegame_accuracy: accuracy(31, 60), endgame_accuracy: accuracy(61),
        claude_narrative: null, calibration_level_used: null, key_moment_move_ply: null, key_moment_explanation: null, created_at: '',
      },
      causalChains: findSlides(moves, solo.color).map(({ root, end }) => ({
        id: `slide-${root.ply_number}-${end.ply_number}`, game_analysis_id: 'solo', root_move_ply: root.ply_number, root_move_san: root.san, root_move_explanation: '',
        terminal_blunder_ply: end.ply_number, terminal_blunder_san: end.san, terminal_blunder_explanation: '', chain_explanation: '', nodes: [],
      })),
      engineChoices: steps.filter(played).map(s => s.ply),
    },
    better: async ply => {
      const step = steps[ply - 1]
      const { best = null, line = [] } = step ? scored.get(step.fen_before)! : {}
      if (!step || !best) return { failed: true }
      const uci = legalUci(step.fen_before, best)
      return played(step) || !uci ? { none: true } : { uci, line: [uci, ...line.slice(1)] }
    },
  }
}
