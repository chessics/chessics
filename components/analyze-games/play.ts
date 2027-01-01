export const ROLES = ['', 'n', 'b', 'r', 'q'] as const

export interface Piece { square: number; white: boolean; role: string }

export const squareOf = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8

export const START: readonly Piece[] = [
  ...Array.from('rnbqkbnr', (role, i) => ({ square: i, white: true, role })),
  ...Array.from({ length: 8 }, (_, i) => ({ square: 8 + i, white: true, role: 'p' })),
  ...Array.from({ length: 8 }, (_, i) => ({ square: 48 + i, white: false, role: 'p' })),
  ...Array.from('rnbqkbnr', (role, i) => ({ square: 56 + i, white: false, role })),
]

export function play(pieces: Piece[], ply: readonly number[]): void {
  for (let i = 0; i < ply.length; i += 2) {
    const piece = pieces[ply[i]!]!
    const to = ply[i + 1]!
    piece.square = to < 0 ? -1 : to % 64
    if (to >= 64) piece.role = ROLES[Math.floor(to / 64)]!
  }
}

export function standing(plies: readonly (readonly number[])[]): Piece[] {
  const pieces = START.map((p) => ({ ...p }))
  plies.forEach((ply) => play(pieces, ply))
  return pieces
}

export const fenOf = (pieces: readonly Piece[]) => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, f) => {
  const p = pieces.find((x) => x.square === (7 - r) * 8 + f)
  return p ? (p.white ? p.role.toUpperCase() : p.role) : '1'
}).join('').replace(/1+/g, (gap) => String(gap.length))).join('/')
