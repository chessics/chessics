import type { Color } from '@/lib/supabase/types'
import { reviewClock } from './clock-view'
import type { ClockHeat, HeatBand } from './recorder/types'

export const HEAT_QUICK_RATIO = 0.5
export const HEAT_LONG_RATIO = 2
export const HEAT_VERY_LONG_RATIO = 4

export const HEAT_BAND_LABEL: Record<HeatBand, string> = {
  quick: 'quicker than usual',
  usual: 'about your usual time',
  long: 'longer than usual',
  very_long: 'much longer than usual',
}

export function heatBandLabel(band: HeatBand): string {
  return HEAT_BAND_LABEL[band]
}

export function usualMoveTimeMs(
  spent: ReadonlyMap<number, number> | null | undefined,
  userColor: Color | null
): number | null {
  if (!spent || (userColor !== 'white' && userColor !== 'black')) return null
  const parity = userColor === 'white' ? 1 : 0
  const times = Array.from(spent)
    .filter(([ply, ms]) => ply % 2 === parity && Math.ceil(ply / 2) >= 6 && Number.isFinite(ms) && ms >= 0)
    .map(([, ms]) => ms)
    .sort((a, b) => a - b)
  if (times.length === 0) return null
  const mid = Math.floor(times.length / 2)
  return times.length % 2 === 1 ? times[mid] : (times[mid - 1] + times[mid]) / 2
}

export function heatBandForSpent(spentMs: number, usualMs: number): HeatBand | null {
  if (!Number.isFinite(spentMs) || !Number.isFinite(usualMs) || spentMs < 0 || usualMs <= 0) {
    return null
  }
  const ratio = spentMs / usualMs
  if (ratio < HEAT_QUICK_RATIO) return 'quick'
  if (ratio <= HEAT_LONG_RATIO) return 'usual'
  if (ratio <= HEAT_VERY_LONG_RATIO) return 'long'
  return 'very_long'
}

export interface ClockHeatInput {
  pgn: string | null | undefined
  moves: readonly { ply_number: number; san: string }[]
  userColor: Color | null
}

export function clockHeat({ pgn, moves, userColor }: ClockHeatInput): ClockHeat {
  if (userColor !== 'white' && userColor !== 'black') return () => null
  const clock = reviewClock(pgn, moves)
  if (!clock) return () => null
  const usualMs = usualMoveTimeMs(clock.spent, userColor)
  if (usualMs === null || usualMs <= 0) return () => null

  const parity = userColor === 'white' ? 1 : 0
  const byPly = new Map<number, HeatBand>()
  clock.spent.forEach((spentMs, ply) => {
    if (ply % 2 !== parity) return
    const band = heatBandForSpent(spentMs, usualMs)
    if (band) byPly.set(ply, band)
  })

  return (ply: number): HeatBand | null => {
    if (!Number.isInteger(ply) || ply < 1) return null
    return byPly.get(ply) ?? null
  }
}
