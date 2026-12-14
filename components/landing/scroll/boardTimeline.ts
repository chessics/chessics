import { range, lerp, easeInOut } from './progress'
import type { SceneTarget } from './board3d'

export const ROOT_PLY = 17
export const BLUNDER_PLY = 26
export const END_PLY = 32
export const FORK_PLY = 19

export const BEATS = {
  title: [0, 0.095],
  game: [0.1, 0.19],
  fine: [0.195, 0.3],
  blunder: [0.345, 0.5],
  rewind: [0.505, 0.62],
  root: [0.63, 0.745],
  why: [0.75, 0.865],
  never: [0.87, 0.94],
  cta: [0.94, 0.99],
} as const

export type BeatName = keyof typeof BEATS

export const BACK_TO_ROOT = [0.905, 0.935] as const

export const PAINT_OFF_MAX_WIDTH = 760

export function beatOpacity(name: BeatName, p: number): number {
  const [a, b] = BEATS[name]
  const w = Math.min(0.02, (b - a) / 4)
  const inn = a <= 0 ? 1 : range(p, a, a + w)
  const out = b >= 1 ? 1 : 1 - range(p, b - w, b)
  return Math.min(inn, out)
}

export interface StoryFrame extends SceneTarget {
  paint: number
  turn: number
}

export function storyAt(p: number): StoryFrame {
  const paint = 1 - range(p, 0.006, 0.06)
  let cam = easeInOut(range(p, 0.004, 0.09))
  cam += range(p, 0.3, 0.36)
  cam += easeInOut(range(p, 0.515, 0.63))
  cam += easeInOut(range(p, 0.75, 0.81))
  const [b0, b1] = BACK_TO_ROOT
  const back = easeInOut(range(p, b0, b1))
  cam -= back
  let ply: number
  if (p < 0.3) ply = lerp(0, ROOT_PLY, easeInOut(range(p, 0.09, 0.29)))
  else if (p < 0.345) ply = lerp(ROOT_PLY, BLUNDER_PLY, range(p, 0.3, 0.34))
  else if (p < 0.45) ply = BLUNDER_PLY
  else if (p < 0.52) ply = lerp(BLUNDER_PLY, END_PLY, range(p, 0.45, 0.5))
  else if (p < 0.75) ply = lerp(END_PLY, ROOT_PLY, easeInOut(range(p, 0.52, 0.615)))
  else if (p < b0) ply = lerp(ROOT_PLY, FORK_PLY, range(p, 0.76, 0.8))
  else ply = lerp(FORK_PLY, ROOT_PLY, range(p, b0, b0 + 0.016))
  const ring = easeInOut(range(p, 0.345, 0.38)) * (1 - easeInOut(range(p, 0.43, 0.45)))
  const spot = range(p, 0.515, 0.6) * (1 - 0.5 * range(p, 0.92, 0.99))
  const played = Math.max(range(p, 0.645, 0.7) * (1 - range(p, 0.758, 0.772)), range(p, b0 + 0.016, b1))
  const fork = range(p, 0.8, 0.84) * (1 - range(p, b0 - 0.005, b0 + 0.008))
  const focus = range(p, 0.75, 0.81) * (1 - back)
  const turn = range(p, 0.875, 0.9)
  return { cam, ply, played, ring, spot, fork, focus, paint, turn }
}
