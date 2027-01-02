import { Chess } from 'chess.js'
import { PIECES } from './wall'

export const OPERA = `[Event "Paris Opera"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl and Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`

export interface Man { piece: number; at: number[] }
export interface Played { head: string[]; moves: string[]; men: Man[]; end: string }

const square = (name: string) => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97
export function played(pgn: string): Played {
  const game = new Chess()
  game.loadPgn(pgn)
  const moves = game.history({ verbose: true }), men: Man[] = []
  new Chess().board().flat().forEach((p, i) => { if (p) men.push({ piece: PIECES.indexOf(p.color === 'w' ? p.type.toUpperCase() : p.type), at: [i] }) })
  for (const m of moves) {
    const from = square(m.from), to = square(m.to), castled = m.san.startsWith('O-O-O') ? [to - 2, to + 1] : m.san.startsWith('O-O') ? [to + 1, to - 1] : null
    const taken = m.flags.includes('e') ? to + (m.color === 'w' ? 8 : -8) : to
    for (const man of men) {
      const was = man.at[man.at.length - 1]!
      man.at.push(was === from ? to : was === taken ? -1 : was === castled?.[0] ? castled[1]! : was)
    }
  }
  return { head: pgn.split('\n\n')[0]!.split('\n'), moves: moves.map((m) => m.san), men, end: pgn.trim().split(/\s+/).pop()! }
}
