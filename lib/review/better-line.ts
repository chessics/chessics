import { Chess } from 'chess.js'
import type { Color } from '@/lib/supabase/types'
import { costFact, followEnd, materialGain, materialOver, type FactMove } from './board-fact'

const MATE_PLIES = 9
const LEAST = 3

export interface BetterLine {
  moves: FactMove[]
  why: string | null
}

export function lineMoves(fen: string, line: readonly string[], ply: number): FactMove[] {
  const board = new Chess(fen)
  const moves: FactMove[] = []
  for (const uci of line) {
    try {
      const m = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      moves.push({ ply_number: ply + moves.length, san: m.san, fen_before: m.before, fen_after: m.after })
    } catch { break }
  }
  return moves
}

const captured = (m: FactMove | undefined) => !!m && m.san.includes('x')

export function betterLine(game: readonly FactMove[], ply: number, color: Color, line: readonly string[],
  { end, mated = false }: { end: number; mated?: boolean }): BetterLine | null {
  const slip = game.find(m => m.ply_number === ply)
  if (!slip) return null
  const all = lineMoves(slip.fen_before, line, ply)
  const mate = all.findIndex(m => m.san.endsWith('#'))
  if (mate >= 0 && mate % 2 === 0 && mate < MATE_PLIES) {
    return { moves: all.slice(0, mate + 1), why: mate === 0 ? 'which is mate' : `which mates in ${mate / 2 + 1}` }
  }
  if (all.length < LEAST) return null
  const moves = all.slice(0, followEnd(all, ply) - ply + 1)
  return { moves, why: reason(game, ply, color, all, moves, end, mated) }
}

function reason(game: readonly FactMove[], ply: number, color: Color, all: FactMove[], moves: FactMove[], end: number, mated: boolean): string | null {
  if (mated) return 'which stops the mate'
  let first = ply
  while (captured(game.find(m => m.ply_number === first - 1))) first--
  const before = game.filter(m => m.ply_number >= first && m.ply_number < ply)
  const gain = (rows: FactMove[]) => materialGain([...before, ...rows], color) ?? 0
  const shown = gain(moves)
  const kept = Math.min(shown, gain(all))
  const played = gain(game.filter(m => m.ply_number >= ply && m.ply_number <= end))
  if (kept > 0 && kept === shown && kept > played) {
    const what = materialOver([...before, ...moves], first, color, 'won', moves[moves.length - 1].ply_number)?.what
    return !what || / and |two|three|four|several/.test(what) ? shown >= 2 ? 'which wins material' : null : `which wins ${what}`
  }
  if (kept < 0) return null
  const cost = costFact(game, ply, color, end)
  const lost = cost && / (?:took|had lost) (.+)$/.exec(cost.clause)?.[1]
  if (!lost) return null
  if (lost === 'a pawn') return 'which doesn’t lose a pawn'
  const piece = /^(?:your|a) (queen|rook|bishop|knight)\b/.exec(lost)?.[1]
  return piece ? `which keeps your ${piece}` : null
}
