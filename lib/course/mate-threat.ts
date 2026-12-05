import { Chess } from 'chess.js'

export function mateThreat(fen: string): string | null {
  let board: Chess
  try {
    board = new Chess(fen)
  } catch {
    return null
  }
  const moves = board.moves()
  const mate = moves.find(san => san.endsWith('#'))
  if (mate) return mate
  for (const san of moves) {
    if (!san.endsWith('+')) continue
    board.move(san)
    const forced = everyReplyAllowsMate(board)
    board.undo()
    if (forced) return san
  }
  return null
}

function everyReplyAllowsMate(board: Chess): boolean {
  return board.moves().every(reply => {
    board.move(reply)
    const mates = board.moves().some(next => next.endsWith('#'))
    board.undo()
    return mates
  })
}
