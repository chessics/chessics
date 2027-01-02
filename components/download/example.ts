import { squares } from '@/lib/download/wall'
import type { Tile } from './wall'

export const ACROSS = 8
const RESULTS: Record<string, Tile['result']> = { w: 'won', d: 'drawn', l: 'lost' }
export interface Shown extends Tile { white: boolean }
export const tiles = (games: readonly string[]): Shown[] => games.map((g) => ({ result: RESULTS[g[0]!]!, white: g[1] === 'w', board: squares(g.slice(2), g[1] === 'w') }))
