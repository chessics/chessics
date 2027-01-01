import { arrowOf, HEAD_LONG, TAIL } from './marks'

export const RED = '#d6344f'
export const BLUE = '#2f6fd6'
export const GRAPHITE = '#12110f'

export const SEEN = 0.85
const BACK = 0.4
const THIN = 0.7

export interface Brush {
  color: string
  seen: number
  weight?: number
}

export const BRUSHES: Record<string, Brush> = {
  mistake: { color: RED, seen: SEEN },
  held: { color: BLUE, seen: SEEN },
  better: { color: BLUE, seen: SEEN },
  alsoHeld: { color: BLUE, seen: SEEN, weight: THIN },
  unchecked: { color: GRAPHITE, seen: SEEN },
  thread: { color: GRAPHITE, seen: BACK },
  pencil: { color: GRAPHITE, seen: BACK },
  pencil_chosen: { color: GRAPHITE, seen: SEEN },
  chain_root: { color: RED, seen: SEEN },
  chain_mid: { color: RED, seen: BACK },
  chain_blunder: { color: RED, seen: SEEN },
  brass: { color: BLUE, seen: SEEN },
  yellow: { color: '#e68f00', seen: 0.5 },
}

export interface ArrowShape {
  orig: string
  dest?: string
  brush: string
  weight?: number
}

type Side = 'white' | 'black'

export const brushOf = (name: string): Brush => BRUSHES[name] ?? BRUSHES.unchecked

const STOP = 0.2
const SHARED = 0.34
const STROKE = 0.2

export const stopFor = (long: number, shared = false): number => Math.min(shared ? SHARED : STOP, Math.max(0, long - TAIL - HEAD_LONG - STROKE))

export function outline(from: string, to: string, side: Side, { t = 1, weight = 1, shared = false, straight }: { t?: number; weight?: number; shared?: boolean; straight?: boolean } = {}): Array<[number, number]> {
  const long = Math.hypot(from.charCodeAt(0) - to.charCodeAt(0), Number(from[1]) - Number(to[1]))
  return arrowOf({ from, to }, side, t, { weight, short: stopFor(long, shared), straight })
}

export function arrowPoints(shape: ArrowShape, side: Side, t = 1, shared = false): string {
  const weight = (shape.weight ?? 1) * (brushOf(shape.brush).weight ?? 1)
  return outline(shape.orig, shape.dest!, side, { t, weight, shared }).map(p => p.map(n => n.toFixed(3)).join(',')).join(' ')
}

export function sharesSquare(shape: ArrowShape, all: readonly ArrowShape[]): boolean {
  return Boolean(shape.dest) && all.some(o => o.dest === shape.dest && o.orig !== shape.orig)
}
