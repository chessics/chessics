import { Chess } from 'chess.js'
import { gameEndSentence } from '@/lib/review/walk'
import type { Result } from '@/lib/supabase/types'
import type { GameReplay } from './replay'

const placement = (fen: string) => fen.split(' ')[0]

export function gameReplay(pgn: string, result: Result | null): GameReplay | null {
  const game = new Chess()
  try {
    game.loadPgn(pgn)
  } catch {
    return null
  }
  const moves = game.history({ verbose: true })
  if (moves.length === 0) return null
  return {
    ending: gameEndSentence(result, pgn),
    sans: moves.map((m) => m.san),
    squares: moves.map((m) => [m.from, m.to]),
    boards: [placement(moves[0].before), ...moves.map((m) => placement(m.after))],
  }
}

const OPERA_GAME =
  '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0'

export const exampleReplay = () => gameReplay(OPERA_GAME, 'win')
