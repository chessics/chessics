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

export function hadMateInOne(m: BoardMove): boolean {
  if (!m.fen_before) return false
  try { return new Chess(m.fen_before).moves().some(san => san.endsWith('#')) } catch { return false }
}
