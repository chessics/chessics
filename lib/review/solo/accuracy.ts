import type { Color } from '@/lib/supabase/types'
import { winChance } from '../win-chance'

interface Scored { ply_number: number; eval_before: number | null; eval_after: number | null }

export function moveAccuracy(before: number, after: number): number {
  if (after >= before) return 100
  return Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411 + 1))
}

const deviation = (xs: number[]) => {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length)
}

export function accuracyOf(moves: readonly Scored[], color: Color, from = 1, to = Infinity): number | null {
  if (!moves.length || moves.some(m => m.eval_before === null || m.eval_after === null)) return null
  const white = [winChance(moves[0].eval_before!), ...moves.map(m => winChance(m.eval_after!))]
  const size = Math.max(2, Math.min(8, Math.floor(moves.length / 10)))
  const sign = color === 'white' ? 1 : -1
  let weighted = 0, weights = 0, inverse = 0, count = 0
  moves.forEach((m, i) => {
    if ((m.ply_number % 2 === 1) !== (color === 'white') || m.ply_number < from || m.ply_number > to) return
    const end = Math.max(size, i + 2)
    const weight = Math.max(0.5, Math.min(12, deviation(white.slice(end - size, end))))
    const score = moveAccuracy(winChance(sign * m.eval_before!), winChance(sign * m.eval_after!))
    weighted += score * weight
    weights += weight
    inverse += 1 / Math.max(1, score)
    count++
  })
  return count ? (weighted / weights + count / inverse) / 2 : null
}

export function accuracyFigures(moves: readonly Scored[], color: Color | null) {
  const at = (from?: number, to?: number) => color && accuracyOf(moves, color, from, to)
  return { overall_accuracy: at(), opening_accuracy: at(1, 30), middlegame_accuracy: at(31, 60), endgame_accuracy: at(61) }
}
