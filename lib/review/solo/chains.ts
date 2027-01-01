import type { Color, MoveClassification } from '@/lib/supabase/types'
import { STABLE_CP, toUserEval } from '@/lib/chains/stands-alone'
import { LOST_CP } from '@/lib/chains/real-chain'
import { MATE_SCORE_CP } from '@/lib/training/grading'

const ROOT_MIN_LOSS_CP = 50
const MAX_LOOKBACK_PLIES = 60
const STILL_WINNING_CP = 500

export interface ChainMove { ply_number: number; san: string; eval_before: number; eval_after: number; eval_delta: number; classification: MoveClassification }

export function storedGrade(before: number, after: number): MoveClassification {
  const loss = before >= MATE_SCORE_CP && after >= STILL_WINNING_CP ? 0 : before - after
  return loss > 200 ? 'blunder' : loss > 100 ? 'mistake' : loss > 50 ? 'inaccuracy' : loss > 10 ? 'good' : 'excellent'
}

export function findSlides(moves: readonly ChainMove[], color: Color): Array<{ root: ChainMove; end: ChainMove }> {
  const at = new Map(moves.map(m => [m.ply_number, m]))
  const own = (ply: number) => (ply % 2 === 1) === (color === 'white')
  const user = (cp: number) => toUserEval(cp, color)
  const blunders = moves.filter(m => m.classification === 'blunder' && own(m.ply_number))
  const out: Array<{ root: ChainMove; end: ChainMove }> = []
  for (const end of blunders) {
    if (user(end.eval_before) >= STABLE_CP || user(end.eval_before) <= LOST_CP) continue
    let root: ChainMove | null = null
    for (let ply = end.ply_number - 1; ply >= Math.max(3, end.ply_number - MAX_LOOKBACK_PLIES); ply--) {
      const m = own(ply) ? at.get(ply) : undefined
      if (!m) continue
      if (m.eval_delta > ROOT_MIN_LOSS_CP) {
        root = m
        if (user(m.eval_before) >= STABLE_CP) break
      } else if (user(m.eval_after) >= STABLE_CP) break
    }
    if (!root || root.classification === 'blunder' || user(root.eval_before) <= LOST_CP) continue
    if (blunders.some(b => b.ply_number > root!.ply_number && b.ply_number < end.ply_number)) continue
    out.push({ root, end })
  }
  return out
}
