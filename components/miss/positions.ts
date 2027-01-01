import { Chess } from 'chess.js'
import type { Answer } from '@/lib/review/chance'
import data from './positions.json'

export interface Position {
  before: string
  gift: string
  fen: string
  level: number
  played: string
  moves: Record<string, [Answer, number, string]>
}
export const POSITIONS = data as unknown as Position[]

const TRADES = 'The trades on e5 cost you a bishop.'
export const SAYS: Array<{ took: string; miss: string; other?: Record<string, string> }> = [
  { took: 'Checkmate. Nothing guarded the rook on e8.', miss: 'Qxe8 was checkmate. Nothing guarded the rook.', other: { c3e5: TRADES, e1e5: TRADES } },
  { took: 'En passant. The pawn now attacks the bishop and the knight.', miss: 'dxc6, en passant, attacks the bishop and the knight at once.' },
]
export const sentences = (text: string) => text.match(/[^.]+\./g)!.map(t => t.trim())
export const gone = (p: Position, uci: string) => p.moves[uci]![1] - p.level <= 5
export const gaveBack = (p: Position, uci: string) => gone(p, uci) ? 'Your chances are back where they were before Black’s blunder.' : 'Most of the chance Black gave you is gone.'

export function really(p: Position, mine: string): string {
  const san = sanOf(p.fen, p.played)
  if (mine === p.played) return `White played ${san} in the real game.`
  if (p.moves[mine]![0] === 'took') return `In the real game White played ${san}, a miss.`
  return `The player in this game missed it${p.moves[mine]![0] === 'miss' ? ' too' : ''}.`
}

export const ends = (uci: string): [string, string] => [uci.slice(0, 2), uci.slice(2, 4)]
export const best = (p: Position) => Object.entries(p.moves).filter(([, m]) => m[0] === 'took').sort((a, b) => b[1][1] - a[1][1])[0]!

export const sanOf = (fen: string, uci: string) => play(fen, uci).san
export function play(fen: string, uci: string) {
  const [from, to] = ends(uci)
  return new Chess(fen).move({ from, to, promotion: uci[4] ?? 'q' })
}

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export function costs(i: number, uci: string): string {
  const p = POSITIONS[i]!, { other } = SAYS[i]!
  if (other?.[uci]) return other[uci]
  const reply = play(play(p.fen, uci).after, p.moves[uci]![2])
  if (reply.san.endsWith('#')) return 'Now Black has checkmate.'
  return `Now the ${NAMES[reply.piece]} takes your ${NAMES[reply.captured!]}.`
}
