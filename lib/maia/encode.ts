export const PLANES = 18

const PIECES = 'pnbrqk'

export const ratingGroup = (elo: number) => (elo < 1100 ? 0 : elo >= 2000 ? 10 : Math.floor(elo / 100) - 10)

export const mirrored = (uci: string) => uci.replace(/[1-8]/g, r => String(9 - Number(r)))

export function encodePosition(fen: string): Float32Array {
  const [board, turn, castling, passant] = fen.split(' ')
  const black = turn === 'b'
  const x = new Float32Array(PLANES * 64)
  const full = (plane: number) => x.fill(1, plane * 64, (plane + 1) * 64)
  board.split('/').forEach((row, fromTop) => {
    const rank = black ? fromTop : 7 - fromTop
    let file = 0
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') { file += Number(ch); continue }
      const mine = (ch === ch.toLowerCase()) === black
      x[(PIECES.indexOf(ch.toLowerCase()) + (mine ? 0 : 6)) * 64 + rank * 8 + file] = 1
      file++
    }
  })
  full(12)
  ;(black ? 'kqKQ' : 'KQkq').split('').forEach((right, i) => { if (castling.includes(right)) full(13 + i) })
  if (passant !== '-') {
    const rank = Number(passant[1]) - 1
    x[17 * 64 + (black ? 7 - rank : rank) * 8 + passant.charCodeAt(0) - 97] = 1
  }
  return x
}

export function readPolicy(logits: ArrayLike<number>, legal: string[], black: boolean, index: ReadonlyMap<string, number>): { uci: string; p: number }[] {
  const scores = legal.map(uci => {
    const at = index.get(black ? mirrored(uci) : uci)
    const score = at === undefined ? NaN : Number(logits[at])
    if (!Number.isFinite(score)) throw new Error(`no score for ${uci}`)
    return score
  })
  const top = Math.max(...scores)
  const weights = scores.map(s => Math.exp(s - top))
  const total = weights.reduce((a, b) => a + b, 0)
  return legal
    .map((uci, i) => ({ uci, p: weights[i] / total }))
    .sort((a, b) => b.p - a.p || (a.uci < b.uci ? -1 : 1))
}
