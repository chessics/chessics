import { found, playedHere, type Found, type PlayedHere } from '@/lib/maia/near-you'
import type { HumanScore } from '@/lib/maia/scores'
import type { Color, Move } from '@/lib/supabase/types'
import { sanToUci } from '@/lib/training/position-answer'
import { isSerious, withGrades } from './grades'
import { isOwn } from './moments'

type Slip = Pick<Move, 'fen_before' | 'san' | 'classification'>

export function missesNearYou(moves: readonly Move[], color: Color | null, scores: ReadonlyMap<number, HumanScore>): Record<number, Found> {
  const out: Record<number, Found> = {}
  if (!color || scores.size === 0) return out
  for (const m of withGrades(moves)) {
    if (!scores.has(m.ply_number) || !isOwn(m.ply_number, color) || !isSerious(m.classification)) continue
    const near = found(scores.get(m.ply_number), sanToUci(m.fen_before, m.san))
    if (near) out[m.ply_number] = near
  }
  return out
}

export function sharesNearYou(slip: Slip, score: HumanScore | undefined, better: string): PlayedHere | null {
  const played = sanToUci(slip.fen_before, slip.san)
  return played && isSerious(slip.classification) ? playedHere(score, better, played) : null
}
