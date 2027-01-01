import { PLACES } from '@/lib/insights/count'

export const RINGS: ReadonlyArray<{ from: number; to: number; across: 1 | 2 }> = [
  ...Array.from({ length: 4 }, (_, i) => ({ from: 3.9 + i * 1.22, to: 3.9 + (i + 1) * 1.22, across: 1 as const })),
  ...Array.from({ length: 5 }, (_, i) => ({ from: 8.78 + i * 1.16, to: 8.78 + (i + 1) * 1.16, across: 2 as const })),
]
export const HUB = 3.9, EDGE = 14.58, RIM = 17.3
const HOUR = Math.PI / 12

export const turnOf = (time: number) => (time - 12) * HOUR
export const spot = (turn: number, r: number): [number, number] => [r * Math.sin(turn), -r * Math.cos(turn)]
export const timeAt = (x: number, z: number) => (((Math.atan2(x, -z) / HOUR + 12) % 24) + 24) % 24

export function placeOf(hour: number, i: number): [number, number] {
  let left = i
  for (const { from, to, across } of RINGS) {
    if (left < across) return spot(turnOf(hour + (left + .5) / across), (from + to) / 2)
    left -= across
  }
  throw new Error(`No place ${i} of ${PLACES}`)
}

export interface Framing { eye: [number, number, number]; look: [number, number, number]; fov: number; shift: [number, number]; lens: number }
export const WIDE: Framing & { aspect: number } = { eye: [0, 62, 50], look: [0, 0, 0], fov: 21, shift: [0, -.05], lens: .3, aspect: 1.3 }
export const SMALL: Framing & { aspect: number } = { eye: [0, 70, 40], look: [0, 0, 0], fov: 24, shift: [0, -.035], lens: .3, aspect: 1.1 }
