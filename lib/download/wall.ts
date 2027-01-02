export const PIECES = 'PNBRQKpnbrqk'

export function squares(fen: string, white: boolean): Uint8Array {
  const board = new Uint8Array(64)
  let at = 0
  for (const c of fen.split(' ', 1)[0]!) {
    if (c === '/' || c === '~') continue
    const gap = Number(c)
    if (gap) { at += gap; continue }
    const piece = PIECES.indexOf(c) + 1
    if (piece) board[white ? at : 63 - at] = piece
    at++
  }
  return board
}

export function rings(most: number, aspect: number): Int16Array {
  const up = Math.ceil(Math.sqrt(most / (4 * aspect))) + 1, across = Math.ceil(up * aspect)
  const cells: [number, number, number, number][] = []
  for (let y = -up; y < up; y++) for (let x = -across; x < across; x++) {
    const far = Math.max(Math.abs(x + .5) / aspect, Math.abs(y + .5))
    if (far <= up - .5) cells.push([far, Math.atan2(y + .5, x + .5), x, y])
  }
  cells.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return Int16Array.from(cells.flatMap(([, , x, y]) => [x, y]))
}

export interface Box { left: number; top: number; right: number; bottom: number }
export function grow(box: Box | null, x: number, y: number): Box {
  return box ? { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x + 1), bottom: Math.max(box.bottom, y + 1) } : { left: x, top: y, right: x + 1, bottom: y + 1 }
}

export function asTheyCame(games: number): { ids: number[]; cells: Int16Array; box: Box; frame: Frame } {
  const cells = rings(games, 1).slice(0, games * 2)
  let box: Box | null = null
  for (let i = 0; i < cells.length; i += 2) box = grow(box, cells[i]!, cells[i + 1]!)
  return { ids: Array.from({ length: games }, (_, i) => i), cells, box: box!, frame: { x: 0, y: 0, width: 1, height: 1 } }
}

export interface Shape { side: number; field: readonly number[]; left: number; top: number; right: number; bottom: number }
export interface Frame { x: number; y: number; width: number; height: number }
function far({ side, field }: Shape, x: number, y: number): number {
  const u = Math.min(1, Math.max(0, x)) * side - .5, v = Math.min(1, Math.max(0, y)) * side - .5, a = Math.max(0, Math.min(side - 2, Math.floor(u))), b = Math.max(0, Math.min(side - 2, Math.floor(v)))
  const s = Math.min(1, Math.max(0, u - a)), t = Math.min(1, Math.max(0, v - b)), f = (i: number, j: number) => field[j * side + i]!
  return (f(a, b) * (1 - s) + f(a + 1, b) * s) * (1 - t) + (f(a, b + 1) * (1 - s) + f(a + 1, b + 1) * s) * t + 100 * Math.hypot(x - Math.min(1, Math.max(0, x)), y - Math.min(1, Math.max(0, y)))
}

export function grid(games: number, aspect: number): { across: number; down: number } {
  const ideal = Math.sqrt(games / aspect)
  let best = { across: games, down: 1 }, least = Infinity
  for (let down = Math.max(1, Math.floor(ideal * .93)); down <= Math.ceil(ideal * 1.07); down++) {
    const across = Math.ceil(games / down), empty = across * down - games, off = Math.abs(Math.log(across / down / aspect))
    if (empty / games * .5 + off * .8 < least) { least = empty / games * .5 + off * .8; best = { across, down } }
  }
  return best
}

const OVER = .06, BEFORE = .08
export function near(s: Shape, high: number, aspect: number): Frame {
  const height = high * (s.bottom - s.top), width = height * aspect, wide = s.right - s.left
  return {
    x: width * (1 - 2 * BEFORE) > wide ? (s.left + s.right - width) / 2 : s.left - BEFORE * width,
    y: high * (1 - OVER) > 1 ? s.bottom - height : s.top - OVER * height, width, height,
  }
}

export function picture(shape: Shape, games: number, won: number, drawn: number, aspect: number): { cells: Int16Array; frame: Frame; box: Box } {
  const { across, down } = grid(games, aspect), left = -Math.floor(across / 2), top = -Math.floor(down / 2), empty = across * down - games
  const cells = Array.from({ length: games }, (_, i) => i + empty)
  const at = (f: Frame, i: number) => far(shape, f.x + ((i % across) + .5) / across * f.width, f.y + (Math.floor(i / across) + .5) / down * f.height)
  const covered = (high: number) => { const f = near(shape, high, across / down); return cells.reduce((n, i) => n + (at(f, i) < 0 ? 1 : 0), 0) }
  let close = nearest(across / down), away = 9
  for (let k = 0; k < 18; k++) { const mid = (close + away) / 2; if (covered(mid) > won + drawn / 2) close = mid; else away = mid }
  const frame = near(shape, away, across / down), from = new Map(cells.map((i) => [i, at(frame, i)])), out = (i: number) => Math.hypot(((i % across) + .5) / across - .5, (Math.floor(i / across) + .5) / down - .5)
  cells.sort((a, b) => from.get(a)! - from.get(b)! || a - b)
  const rest = cells.splice(won + drawn).sort((a, b) => out(a) - out(b) || a - b)
  return { cells: Int16Array.from([...cells, ...rest].flatMap((i) => [(i % across) + left, Math.floor(i / across) + top])), frame, box: { left, top, right: left + across, bottom: top + down } }
}

const nearest = (aspect: number) => Math.max(.56, .54 / aspect)
const ENOUGH = 60
const MOST = .6

const SCANT = 12
export const roomy = (games: number) => (games < SCANT ? Math.round(24 + games * 1.3) : games)

export function arrange(shape: Shape, games: readonly { result: string }[], ids: readonly number[], aspect: number): { ids: number[]; cells: Int16Array; frame: Frame; box: Box; stone: boolean; knight: { of: 'won' | 'lost'; count: number } | null } {
  const those = (result: string) => ids.filter((i) => games[i]!.result === result), won = those('won'), drawn = those('drawn'), lost = those('lost')
  const of = won.length > ids.length * MOST ? 'lost' : 'won', [inside, behind] = of === 'won' ? [won, lost] : [lost, won]
  if (ids.length < ENOUGH || inside.length < ENOUGH / 4) {
    const b = bed(shape, roomy(ids.length), aspect, of)
    return { ids: [...ids], cells: Int16Array.from(b.place(ids.map((i) => games[i]!.result)).flatMap((c) => c!)), frame: b.frame, box: b.box, stone: ids.length < SCANT, knight: null }
  }
  return { ids: [...inside, ...drawn, ...behind], ...picture(shape, ids.length, inside.length, drawn.length, aspect), stone: false, knight: { of, count: inside.length } }
}

export const HALF = .62
export function expected(count: number, { done, of }: { done: number; of: number | null }, site: 'chess.com' | 'lichess'): number {
  if (!of) return count * 2
  if (site === 'lichess') return Math.max(count, of)
  const some = 3 * Math.max(0, 1 - done / of)
  return Math.max(count, Math.round((count + 20 * some) / (Math.max(1, done) + some) * of))
}
export const share = (count: number, { done, of }: { done: number; of: number | null }) => (of ? Math.min(1, done / of) : count / (count + 1500))
export const ahead = (part: number) => .1 + .9 * part
export const misfits = (places: number, count: number, total: number) => count > places || total > places * 1.25 || total < places * .72

export interface Bed {
  box: Box; frame: Frame; places: number
  place(results: readonly string[]): ([number, number] | null)[]
  level(): number
}
export function bed(shape: Shape, games: number, aspect: number, of: 'won' | 'lost'): Bed {
  const { across, down } = grid(Math.max(1, games), aspect), left = -Math.floor(across / 2), top = -Math.floor(down / 2), frame = near(shape, HALF, across / down)
  const from = (i: number) => far(shape, frame.x + (i % across + .5) / across * frame.width, frame.y + (down - 1 - Math.floor(i / across) + .5) / down * frame.height)
  let next = 0
  return {
    box: { left, top, right: left + across, bottom: top + down }, frame, places: across * down,
    place(results) {
      const free = Array.from({ length: Math.max(0, Math.min(results.length, across * down - next)) }, (_, k) => next + k), at = new Map(free.map((i) => [i, from(i)]))
      next += free.length
      free.sort((a, b) => at.get(a)! - at.get(b)! || a - b)
      const rank = (r: string) => (r === of ? 0 : r === 'drawn' ? 1 : 2), cells: ([number, number] | null)[] = results.map(() => null)
      results.slice(0, free.length).map((r, k) => [rank(r), k] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, k], n) => { const i = free[n]!; cells[k] = [i % across + left, top + down - 1 - Math.floor(i / across)] })
      return cells
    },
    level: () => Math.floor(next / across) / down,
  }
}
export const maker = (games: readonly { result: string }[]): 'won' | 'lost' => (games.reduce((n, g) => n + (g.result === 'won' ? 1 : 0), 0) > games.length * MOST ? 'lost' : 'won')
export function front(games: number, width: number, height: number): { x: number; y: number; size: number }[] {
  const across = games > 5 ? Math.ceil(games / 2) : games, down = games > 5 ? 2 : 1, apart = width < 700 ? .15 : .1, edge = width < 700 ? 20 : 56, low = height < 420 ? 70 : 104
  const size = Math.floor(Math.min(230, (width - 2 * edge) / (across + (across - 1) * apart), (height - low - 12) / (down + (down - 1) * apart)))
  return Array.from({ length: games }, (_, i) => {
    const r = Math.floor(i / across), many = Math.min(across, games - r * across)
    return { x: width / 2 + (i % across - (many - 1) / 2) * size * (1 + apart), y: height - low - size / 2 - (down - 1 - r) * size * (1 + apart), size }
  })
}
