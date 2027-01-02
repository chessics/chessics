import type { MaiaMove } from '@/lib/maia/client'

export const THINK = { MIN_MS: 450, MAX_MS: 2600, JITTER: 0.25 } as const

export function thinkMs(moves: readonly MaiaMove[], rng: () => number): number {
  const total = moves.reduce((sum, m) => sum + m.p, 0)
  const top = total > 0 ? Math.max(...moves.map(m => m.p)) / total : 1
  const ms = THINK.MIN_MS + (THINK.MAX_MS - THINK.MIN_MS) * (1 - top) * (1 + THINK.JITTER * (2 * rng() - 1))
  return Math.round(Math.min(THINK.MAX_MS, Math.max(THINK.MIN_MS, ms)))
}
