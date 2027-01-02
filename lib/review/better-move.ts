import { gradeCommit, legalUci, MATE_SCORE_CP, type GradingEngine } from '@/lib/training/grading'
import { sanToUci } from '@/lib/training/position-answer'
import { isFault, withGrades, type GradableMove } from './grades'
import { isOwn } from './moments'
import type { BoardMove } from './board-grade'
import type { PlayedHere } from '@/lib/maia/near-you'
import type { Color } from '@/lib/supabase/types'

export type BetterMove = { uci: string; line?: string[]; near?: PlayedHere } | { none: true } | { failed: true }
export type AskBetterMove = (ply: number) => Promise<BetterMove>

export const BETTER_MOVE_BUDGET_MS = 9000

export function ownSlip<T extends GradableMove & BoardMove>(moves: readonly T[], ply: number, color: Color | null): T | null {
  if (!color || !isOwn(ply, color)) return null
  const move = withGrades(moves).find(m => m.ply_number === ply)
  return move && isFault(move.classification) ? move : null
}

export async function findBetterMove(
  slip: { fen_before: string; san: string }, stored: string | null, engine: () => GradingEngine,
): Promise<BetterMove> {
  const fen = slip.fen_before
  const played = sanToUci(fen, slip.san)
  if (!played) return { failed: true }
  const kept = stored && legalUci(fen, stored)
  if (kept) return kept === played ? { none: true } : { uci: kept }

  const live = engine()
  const first = (await live.evaluate(fen))?.pv?.[0]
  const best = first ? legalUci(fen, first) : null
  if (!best) return { failed: true }
  const { correct, best_eval_cp: withBest, chosen_eval_cp: withPlayed } = await gradeCommit(
    { fen, chosenMove: played, bestMove: best, gameMoveUci: null }, live)
  if (correct === null) return { failed: true }
  const mateLetGo = withBest !== null && withPlayed !== null && withBest >= MATE_SCORE_CP && withPlayed < MATE_SCORE_CP
  return correct && !mateLetGo ? { none: true } : { uci: best }
}
