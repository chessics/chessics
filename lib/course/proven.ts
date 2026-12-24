import { Chess } from 'chess.js'
import { toUserEval } from '../chains/stands-alone'
import { isFiniteCp } from '../eval-cp'
import type { Color } from '../supabase/types'
import type { CourseMove } from './course'
import { threatAfter } from './path-boards'

export const AS_GOOD_CP = 50
const CAP_CP = 1000

const scored = (cp: number, color: Color) => Math.max(-CAP_CP, Math.min(CAP_CP, toUserEval(cp, color)))

export function asGoodAsBest(row: CourseMove, next: CourseMove, color: Color): boolean {
  if (!isFiniteCp(row.eval_after) || !isFiniteCp(next.eval_after)) return false
  return scored(next.eval_after, color) - scored(row.eval_after, color) <= AS_GOOD_CP
}

export function takenRightly(key: 'moved' | 'lastmove', row: CourseMove, previous: CourseMove | undefined, next: CourseMove | undefined, color: Color): boolean {
  if (!next || next.fen_before !== row.fen_after || !isFiniteCp(row.eval_after) || !isFiniteCp(next.eval_after)) return false
  const lastMove = previous && previous.fen_after === row.fen_before ? { fen: previous.fen_before } : null
  const shown = threatAfter({ key, fenBefore: row.fen_before, san: row.san, lastMove, reply: null })
  try {
    if (!shown || new Chess(next.fen_before).move(next.san).san !== shown.san) return false
  } catch {
    return false
  }
  return asGoodAsBest(row, next, color)
}
