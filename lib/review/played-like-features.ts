import { moveAccuracy } from './solo/accuracy'
import type { ClockTimeControl } from '../clock'
import type { Move } from '../supabase/types'
import { winChance } from './win-chance'

export type ScoredMove = Pick<Move, 'ply_number' | 'eval_before' | 'eval_after'>
export type Pool = 'bullet' | 'blitz' | 'rapid'
export type Scale = 'chess_com' | 'lichess'

export function poolOf(scale: Scale, { baseMs, incrementMs }: ClockTimeControl): Pool | null {
  const seconds = (baseMs + 40 * incrementMs) / 1000
  if (scale === 'lichess') {
    if (seconds < 30 || seconds >= 1500) return null
    return seconds < 180 ? 'bullet' : seconds < 480 ? 'blitz' : 'rapid'
  }
  if (seconds < 10 || seconds > 3600) return null
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : 'rapid'
}

export function cost(moves: readonly ScoredMove[], color: 'white' | 'black', weights: number[]) {
  const sign = color === 'white' ? 1 : -1
  const [small, moderate, large, severe, harmonic, earlyLead] = weights
  let n = 0, total = 0, inverse = 0, easy = 0
  for (const m of moves) {
    if ((m.ply_number % 2 === 1) !== (sign === 1)) continue
    const before = winChance(sign * m.eval_before!)
    const after = winChance(sign * m.eval_after!)
    const loss = Math.max(0, before - after)
    total += small * Math.min(4, loss)
      + moderate * Math.max(0, Math.min(8, loss - 4))
      + large * Math.max(0, Math.min(18, loss - 12))
      + severe * Math.max(0, loss - 30)
    if (n < 15 && sign * m.eval_before! >= 300) easy++
    inverse += 1 / Math.max(1, moveAccuracy(before, after))
    n++
  }
  return { n, value: total / n + earlyLead * easy / 15 + harmonic * Math.max(0, 100 - n / inverse) }
}
