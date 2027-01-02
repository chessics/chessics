import type { Platform } from '../supabase/types'

export type HumanScore = {
  moveId: string
  model: string
  weightsSha: string
  eloUsed: number
  eloBand: number
  platform: Platform
  ratingSource: string
  pPlayed: number
  topUci: string
  pTop: number
} & (
  | { bestUci: string; pBest: number; engineLabel: string; depth: number }
  | { bestUci: null; pBest: null; engineLabel: null; depth: null }
) & {
  pGood?: number | null
  goodMoves?: number | null
}

export type VisibilityBand = 'rarely_found' | 'sometimes_found' | 'usually_found'

export const SOMETIMES_FOUND_MIN = 1 / 3
export const USUALLY_FOUND_MIN = 2 / 3

export function visibilityBand(pBest: number | null): VisibilityBand | null {
  if (pBest === null || !Number.isFinite(pBest) || pBest < 0 || pBest > 1) return null
  if (pBest < SOMETIMES_FOUND_MIN) return 'rarely_found'
  if (pBest < USUALLY_FOUND_MIN) return 'sometimes_found'
  return 'usually_found'
}

export const CHESS_COM_ELO_OFFSET = 0
export const LICHESS_ELO_OFFSET = 0

export function toMaiaElo(rating: number, platform: Platform): number {
  return rating + (platform === 'chess_com' ? CHESS_COM_ELO_OFFSET : platform === 'lichess' ? LICHESS_ELO_OFFSET : 0)
}
