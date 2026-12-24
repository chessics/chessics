import { Chess } from 'chess.js'
import type { FinalBoard } from '@/lib/analyze/wall'

export function finalBoard(pgn: string): FinalBoard | null {
  const game = new Chess()
  try {
    game.loadPgn(pgn)
  } catch {
    return null
  }
  const board = game.fen().split(' ')[0]
  const last = game.undo()
  return last ? { board, last: [last.from, last.to] } : null
}
