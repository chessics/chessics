import { Chess } from 'chess.js'
import { CAPTURE_PIECES } from '@/lib/board/played-capture'
import { staticExchange } from '@/lib/course/board-habits'

export const A_PIECE_HUNG = 2
export const A_ROOK_HUNG = 5

export interface BoardMove { san: string; fen_before?: string | null; fen_after?: string | null }

export function leftToTake(m: BoardMove): number {
  if (!m.fen_before) return 0
  try {
    const move = new Chess(m.fen_before).move(m.san)
    const won = (move.captured ? CAPTURE_PIECES[move.captured][1] : 0) + (move.promotion ? CAPTURE_PIECES[move.promotion][1] - 1 : 0)
    const after = new Chess(move.after)
    let most = 0
    for (const row of after.board()) for (const piece of row) {
      if (piece && piece.color === move.color && piece.type !== 'k') most = Math.max(most, staticExchange(move.after, piece.square))
    }
    return Math.max(0, most - won)
  } catch {
    return 0
  }
}

const mateInOne = (board: Chess) => board.moves().some(san => san.endsWith('#'))

export function hadMateInOne(m: BoardMove): boolean {
  if (!m.fen_before) return false
  try { return mateInOne(new Chess(m.fen_before)) } catch { return false }
}

export function onlyKingAndPawns(m: BoardMove): boolean | null {
  const [board, turn] = m.fen_before?.split(' ') ?? []
  if (!board || (turn !== 'w' && turn !== 'b')) return null
  return !(turn === 'w' ? /[QRBN]/ : /[qrbn]/).test(board)
}

export function allowsMateInOne(m: BoardMove): boolean {
  if (!m.fen_before) return false
  try {
    const board = new Chess(m.fen_before)
    board.move(m.san)
    return mateInOne(board)
  } catch { return false }
}
