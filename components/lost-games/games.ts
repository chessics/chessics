export interface Game { kind: 'b' | 'm' | 'd' | 'n'; move: number }
export const SIDE = 10
export const TILE = 1.75
export const LAST_MOVE = 72

export function unpack(hundred: string): Game[] {
  const games = hundred.split(' ').map((s) => ({ kind: s[0] as Game['kind'], move: Number(s.slice(1)) }))
  return [...games, ...Array.from({ length: 100 - games.length }, () => ({ kind: 'n' as const, move: Infinity }))]
}

export const moveAt = (start: number, seconds: number) => {
  const t = Math.max(0, seconds), late = Math.max(0, t - Math.max(0, 36 - start) / 8)
  return Math.floor(start + 8 * t + 7 * late * late)
}

export function lostBy(games: readonly Game[], move: number) {
  const gone = games.filter((g) => g.move <= move)
  return { lost: gone.length, blunders: gone.filter((g) => g.kind === 'b').length }
}

export function placeOf(i: number): [number, number] {
  return [((i % SIDE) - (SIDE - 1) / 2) * TILE, ((SIDE - 1) / 2 - Math.floor(i / SIDE)) * TILE]
}

export function squareAt(x: number, z: number): number | null {
  const col = Math.floor(x / TILE + SIDE / 2), row = Math.floor(SIDE / 2 - z / TILE)
  return col < 0 || row < 0 || col >= SIDE || row >= SIDE ? null : row * SIDE + col
}

export function seenAt({ eye, look, fov, shift, aspect }: Framing & { aspect: number }, x: number, z: number, y = 0) {
  const unit = (v: number[]) => { const l = Math.hypot(...v); return v.map((n) => n / l) }
  const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
  const ahead = unit(look.map((n, k) => n - eye[k]!)), right = unit(cross(ahead, [0, 1, 0])), up = cross(right, ahead)
  const to = [x - eye[0], y - eye[1], z - eye[2]], tall = 2 * dot(to, ahead) * Math.tan((fov * Math.PI) / 360)
  return { x: .5 + dot(to, right) / (tall * aspect) + shift[0], y: .5 - dot(to, up) / tall + shift[1] }
}

export const cornersOf = (view: Framing & { aspect: number }, i: number) => {
  const [x, z] = placeOf(i), h = TILE / 2
  return ([[-h, h], [h, h], [h, -h], [-h, -h]] as const).map(([dx, dz]) => seenAt(view, x + dx, z + dz))
}

export function lie(points: ArrayLike<number>, foot: number, top: number) {
  let gap = Infinity
  for (let i = 0; i < points.length; i += 3) if (points[i + 1]! > top * .3) gap = Math.min(gap, Math.atan2(foot - Math.hypot(points[i]!, points[i + 2]!), points[i + 1]!))
  return { foot, rest: Math.PI / 2 + gap }
}

export interface Framing { eye: [number, number, number]; look: [number, number, number]; fov: number; shift: [number, number]; lens?: number }
export const WIDE: Framing & { aspect: number } = { eye: [6, 14, 24], look: [0, 0, 0], fov: 28.71, shift: [.0783, -.0867], aspect: 1.68 }
export const SMALL: Framing & { aspect: number } = { eye: [4, 20, 20], look: [0, 0, 0], fov: 35.75, shift: [.0709, -.0768], aspect: 1.25 }
export const CLOSE: Framing = { eye: [-8, 3.4, 16.5], look: [-5.6, .7, 7.6], fov: 30, shift: [.2, -.1], lens: .22 }

export type Packed = [number, string, number, number | null, string, string, string, string, string, string, number, number]

export const redGame = (games: readonly Game[], i: number) => (games[i]?.kind === 'b' ? games.slice(0, i).filter((g) => g.kind === 'b').length : -1)
export const kingOf = (games: readonly Game[], n: number) => games.findIndex((g, i) => g.kind === 'b' && redGame(games, i) === n)

export const FRONT = [3, 7] as const
export function under(view: Framing & { aspect: number }, king: number) {
  const [x] = placeOf(Math.min(FRONT[1], Math.max(FRONT[0], king % SIDE))), edge = (SIDE / 2) * TILE
  return { x: seenAt(view, x, edge).x.toFixed(4), y: seenAt(view, x, edge + .5, -.1).y.toFixed(4) }
}
export function frontGame(games: readonly Game[], real: ReadonlyArray<Packed | null>) {
  const near = games.flatMap((_, i) => { const n = i >= FRONT[0] && i <= FRONT[1] ? redGame(games, i) : -1; return real[n] ? [n] : [] })
  return near.find((n) => /^(mate|the queen)/.test(real[n]![9])) ?? Math.max(0, real.findIndex(Boolean))
}

const chance = (cp: number) => 1 / (1 + Math.exp(-.00368208 * Math.max(-1500, Math.min(1500, cp))))

export function moved(fen: string, ucis: readonly string[]) {
  const rows = fen.split(' ')[0]!.split('/').map((r) => r.replace(/\d/g, (n) => '.'.repeat(Number(n))).split(''))
  const at = (sq: string) => [8 - Number(sq[1]), sq.charCodeAt(0) - 97] as const
  for (const u of ucis) { const [r, f] = at(u.slice(0, 2)), [r2, f2] = at(u.slice(2, 4)); rows[r2]![f2] = rows[r]![f]!; rows[r]![f] = '.' }
  return rows.map((r) => r.join('').replace(/\.+/g, (d) => String(d.length))).join('/')
}

export function readGame([rating, side, move, spent, fen, blunder, san, line, reply, lost, from, to]: Packed) {
  const loser = side === 'w' ? 'white' : 'black', winner = side === 'w' ? 'black' : 'white'
  return {
    rating, loser, winner, move, fen, blunder, after: moved(fen, [blunder]), line: line.split(' '),
    spent: spent === null ? null : Math.round(spent),
    blunderName: `${move}${side === 'w' ? '.' : '...'}${san}`,
    replyName: `${side === 'w' ? move : move + 1}${side === 'w' ? '...' : '.'}${reply}`,
    lost: `${side === 'w' ? 'White' : 'Black'} ${lost === 'mate' ? 'was checkmated' : `lost ${lost}`}.`,
    before: 1 - chance(from), now: 1 - chance(to),
  } as const
}
