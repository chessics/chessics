import type { PathBoard } from './path-boards'

export interface Crop {
  x: number
  y: number
  n: number
}

type Side = 'white' | 'black'

export function cell(square: string, side: Side): [number, number] {
  const f = square.charCodeAt(0) - 97
  const r = Number(square[1]) - 1
  return side === 'white' ? [f, 7 - r] : [7 - f, r]
}

export const within = ({ x, y, n }: Crop, square: string, side: Side): boolean => {
  const [cx, cy] = cell(square, side)
  return cx >= x && cx < x + n && cy >= y && cy < y + n
}

export interface Placed {
  square: string
  role: string
  color: Side
}

const ROLES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function piecesOf(fen: string): Placed[] {
  const out: Placed[] = []
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        f += Number(ch)
        continue
      }
      const role = ROLES[ch.toLowerCase()]
      if (role) out.push({ square: `${'abcdefgh'[f]}${8 - r}`, role, color: ch === ch.toUpperCase() ? 'white' : 'black' })
      f++
    }
  })
  return out
}

const LEAST = 4

export function lostOn(b: Pick<PathBoard, 'after' | 'to' | 'color' | 'threat'>): string {
  if (!b.threat) return b.to
  const king = b.threat.takes === 'mate' && piecesOf(b.after).find(p => p.role === 'king' && p.color === b.color)
  return king ? king.square : b.threat.to
}

export function cropOf(b: Pick<PathBoard, 'after' | 'to' | 'color' | 'threat'>): Crop {
  const squares = !b.threat ? [b.to] : [b.threat.takes === 'mate' ? lostOn(b) : b.threat.from, b.threat.to]
  const cells = squares.map(s => cell(s, b.color))
  const xs = cells.map(c => c[0])
  const ys = cells.map(c => c[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const n = Math.max(LEAST, x1 - x0 + 1, y1 - y0 + 1)
  const place = (from: number, to: number) => Math.max(0, Math.min(8 - n, Math.floor((from + to + 1 - n) / 2)))
  return { x: place(x0, x1), y: place(y0, y1), n }
}

export function played(fen: string, m: { from: string; to: string; san: string }): string {
  const at = new Map(piecesOf(fen).map(p => [p.square, p]))
  const mover = at.get(m.from)
  if (!mover) return fen
  at.delete(m.from)
  if (mover.role === 'pawn' && m.from[0] !== m.to[0] && !at.has(m.to)) at.delete(`${m.to[0]}${m.from[1]}`)
  const promoted = /=([QRBN])/.exec(m.san)
  at.set(m.to, { ...mover, square: m.to, role: promoted ? ROLES[promoted[1].toLowerCase()] : mover.role })
  if (mover.role === 'king' && Math.abs(m.from.charCodeAt(0) - m.to.charCodeAt(0)) === 2) {
    const short = m.to[0] === 'g'
    const rook = at.get(`${short ? 'h' : 'a'}${m.to[1]}`)
    if (rook) {
      at.delete(rook.square)
      const square = `${short ? 'f' : 'd'}${m.to[1]}`
      at.set(square, { ...rook, square })
    }
  }
  const letter = (p: Placed) => {
    const l = Object.keys(ROLES).find(k => ROLES[k] === p.role)!
    return p.color === 'white' ? l.toUpperCase() : l
  }
  const rows = Array.from({ length: 8 }, (_, r) => {
    let row = ''
    let empty = 0
    for (const f of 'abcdefgh') {
      const p = at.get(`${f}${8 - r}`)
      if (!p) {
        empty++
        continue
      }
      row += (empty || '') + letter(p)
      empty = 0
    }
    return row + (empty || '')
  })
  return [rows.join('/'), ...fen.split(' ').slice(1)].join(' ')
}
