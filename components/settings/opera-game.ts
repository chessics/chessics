import { Chess } from 'chess.js'

const GAME = '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#'
export const PREVIEW_FROM = 18
const SCORES = [298, 303, 497, 490, 496, 493, 505, 540, 612, 637, 834, 772, null, null, null, null]
const MATE = 10_000

export interface Stop {
  fen: string
  last: [string, string]
  move: string
}

function stops(from: number, to?: number): Stop[] {
  const game = new Chess()
  game.loadPgn(GAME)
  return game.history({ verbose: true }).map((m, i) => ({
    fen: m.after,
    last: [m.from, m.to] as [string, string],
    move: `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${m.san}`,
  })).slice(from - 1, to)
}

export const previewStops = (): (Stop & { cp: number })[] => stops(PREVIEW_FROM).map((s, i) => ({ ...s, cp: SCORES[i] ?? MATE }))

export const replayStops = (): { before: Stop; asked: Stop; line: Stop[] } => {
  const [before, asked, ...line] = stops(16, 21)
  return { before, asked, line }
}
