export type Result = 'won' | 'drawn' | 'lost'
export type End = 'mate' | 'resign' | 'time' | 'other'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical'
export const SPEEDS: readonly Speed[] = ['bullet', 'blitz', 'rapid', 'classical']
export interface Game {
  at: number
  took: number | null
  result: Result
  white: boolean
  gap: number | null
  end: End
  opening: string | null
  speed: Speed | null
}

export type Three = [number, number, number]
export const total = (t: Three) => t[0] + t[1] + t[2]
export const share = (t: Three) => (total(t) ? Math.round((100 * t[0]) / total(t)) : 0)

type Ends = Record<End, number>
export interface Counts {
  hours: Three[]
  days: Three[]
  white: Three
  black: Three
  above: Three
  level: Three
  below: Three
  speeds: Record<Speed, Three>
  wonBy: Ends
  lostBy: Ends
  openings: { white: boolean; name: string; games: Three }[]
}

const place = (g: Game) => (g.result === 'won' ? 0 : g.result === 'drawn' ? 1 : 2)
const none = (): Three => [0, 0, 0]
const ends = (): Ends => ({ mate: 0, resign: 0, time: 0, other: 0 })
export const GAP = 50
export const OPENING_GAMES = 10, OPENINGS = 3

export type Clock = (at: number) => [number, number]
const ownClock: Clock = (at) => { const d = new Date(at); return [d.getHours(), d.getDay()] }

export function count(games: readonly Game[], clock: Clock = ownClock): Counts {
  const c: Counts = { hours: Array.from({ length: 24 }, none), days: Array.from({ length: 7 }, none), white: none(), black: none(), above: none(), level: none(), below: none(), speeds: { bullet: none(), blitz: none(), rapid: none(), classical: none() }, wonBy: ends(), lostBy: ends(), openings: [] }
  const named = new Map<string, { white: boolean; name: string; games: Three }>()
  for (const g of games) {
    const i = place(g), [hour, day] = clock(g.at)
    c.hours[hour]![i]++
    c.days[day]![i]++
    c[g.white ? 'white' : 'black'][i]++
    if (g.gap !== null) c[g.gap >= GAP ? 'above' : g.gap <= -GAP ? 'below' : 'level'][i]++
    if (g.speed) c.speeds[g.speed][i]++
    if (i !== 1) c[i === 0 ? 'wonBy' : 'lostBy'][g.end]++
    if (g.opening) {
      const key = `${g.white}${g.opening}`
      if (!named.has(key)) named.set(key, { white: g.white, name: g.opening, games: none() })
      named.get(key)!.games[i]++
    }
  }
  const most = Array.from(named.values()).filter((o) => total(o.games) >= OPENING_GAMES).sort((a, b) => total(b.games) - total(a.games))
  c.openings = [true, false].flatMap((white) => most.filter((o) => o.white === white).slice(0, OPENINGS))
  return c
}

export const DAY_GAMES = 5
export interface Day { first: number; last: number; games: Game[] }

export function busiestDay(games: readonly Game[], dayOf = (at: number) => new Date(at).toDateString()): Day | null {
  const days = new Map<string, Game[]>()
  for (const g of games) { const key = dayOf(g.at), had = days.get(key); if (had) had.push(g); else days.set(key, [g]) }
  let most: Game[] = []
  const last = (some: readonly Game[]) => Math.max(...some.map((g) => g.at))
  days.forEach((d) => { if (d.length > most.length || (d.length === most.length && last(d) > last(most))) most = d })
  return most.length < DAY_GAMES ? null : { first: Math.min(...most.map((g) => g.at)), last: last(most), games: most }
}

const MINUTE = 60_000, LONGEST = 5 * 60 * MINUTE
export const length = (from: number, to: number) => (to >= from && to - from <= LONGEST ? to - from : null)
export function timeSpent(games: readonly Game[]): number | null {
  const known = games.flatMap((g) => (g.took === null ? [] : [g.took]))
  return games.length && known.length >= .98 * games.length ? known.reduce((a, b) => a + b, 0) : null
}

export const FEWEST = 30
export const DAYS = 6
export const EACH = 5
const LUCK = .04, SHUFFLES = 999
export const TRIED = 2
export const FIRST = LUCK / TRIED

export interface Group {
  cells: number[]
  games: number
  won: number
  rest: number
}
export interface Compared {
  groups: Group[]
  best: Group | null
  worst: Group | null
  top: Group | null
  luck: number
}
export interface Mark { cell: number; day: number; won: boolean }

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const far = (won: number, games: number, wins: number, all: number) => (won / games - (wins - won) / (all - games)) / Math.sqrt(1 / games + 1 / (all - games))

function against(cells: readonly Three[], groups: readonly number[][]): Group[] {
  const all = cells.reduce((a, c) => a + total(c), 0), wins = cells.reduce((a, c) => a + c[0], 0)
  return groups.flatMap((g) => {
    const games = g.reduce((a, i) => a + total(cells[i]!), 0), won = g.reduce((a, i) => a + cells[i]![0], 0), left = all - games
    if (games < FEWEST || left < FEWEST || g.some((i) => total(cells[i]!) < EACH)) return []
    return [{ group: { cells: g, games, won, rest: (wins - won) / left }, z: far(won, games, wins, all) }]
  }).sort((a, b) => b.z - a.z).map((g) => g.group)
}

function beat<T extends { group: Group; z: number }>(groups: Group[], fair: readonly T[], clearest: number[], limit: number, games: number, wins: number): Compared {
  const luck = (z: number) => (1 + clearest.filter((v) => v >= Math.abs(z) - 1e-9).length) / (SHUFFLES + 1), sure = fair.filter((f) => luck(f.z) <= limit)
  const best = sure.find((f) => f.z > 0) ?? null, worst = [...sure].reverse().find((f) => f.z < 0) ?? null
  const apart = ({ group: g }: T) => Math.abs(far(g.won, g.games, wins, games))
  const top = best && worst ? (apart(best) >= apart(worst) ? best : worst) : best ?? worst
  return { groups, best: best && best.group, worst: worst && worst.group, top: top && top.group, luck: luck(top ? top.z : Math.max(...fair.map((f) => Math.abs(f.z)))) }
}

const NOTHING = (groups: Group[]): Compared => ({ groups, best: null, worst: null, top: null, luck: 1 })
function daysOf(marks: readonly Mark[], inside: ReadonlySet<number>) {
  const here = new Set<number>(), there = new Set<number>()
  for (const m of marks) (inside.has(m.cell) ? here : there).add(m.day)
  return Math.min(here.size, there.size)
}

export function compareTimes(marks: readonly Mark[], cells: number, groups: readonly number[][], limit = LUCK): Compared {
  const sums = Array.from({ length: cells }, none)
  for (const m of marks) sums[m.cell]![m.won ? 0 : 2]++
  const made = against(sums, groups), wins = marks.reduce((a, m) => a + +m.won, 0), n = marks.length
  const fair = made.filter((g) => daysOf(marks, new Set(g.cells)) >= DAYS).map((group) => ({ group, z: far(group.won, group.games, wins, n) }))
  if (!fair.length) return NOTHING(made)

  const next = random(20270101), clearest: number[] = [], won = new Float64Array(cells)
  for (let s = 0; s < SHUFFLES; s++) {
    const by = 1 + Math.floor(next() * (n - 1))
    won.fill(0)
    for (let i = 0; i < n; i++) if (marks[(i + by) % n]!.won) won[marks[i]!.cell]++
    clearest.push(Math.max(...fair.map(({ group: g }) => Math.abs(far(g.cells.reduce((a, c) => a + won[c]!, 0), g.games, wins, n)))))
  }
  return beat(made, fair, clearest, limit, n, wins)
}

export function compare(marks: readonly Mark[], cells: number, groups: readonly number[][], limit = LUCK): Compared {
  const sums = Array.from({ length: cells }, none), days = new Map<number, number>()
  for (const m of marks) { sums[m.cell]![m.won ? 0 : 2]++; if (!days.has(m.day)) days.set(m.day, days.size) }
  const made = against(sums, groups), wins = marks.reduce((a, m) => a + +m.won, 0), share = wins / (marks.length || 1)
  const fair = made.flatMap((group) => {
    const inside = new Set(group.cells), adds = new Float64Array(days.size)
    for (const m of marks) adds[days.get(m.day)!]! += (+m.won - share) * (inside.has(m.cell) ? 1 / group.games : -1 / (marks.length - group.games))
    const spread = Math.sqrt(adds.reduce((a, x) => a + x * x, 0))
    return daysOf(marks, inside) < DAYS || spread < 1e-12 ? [] : [{ group, adds: adds.map((x) => x / spread), z: (group.won / group.games - group.rest) / spread }]
  })
  if (!fair.length) return NOTHING(made)

  const next = random(20270101), clearest: number[] = [], side = new Int8Array(days.size)
  for (let s = 0; s < SHUFFLES; s++) {
    for (let d = 0; d < side.length; d++) side[d] = next() < .5 ? 1 : -1
    let most = 0
    for (const { adds } of fair) {
      let z = 0
      for (let d = 0; d < side.length; d++) z += side[d]! * adds[d]!
      most = Math.max(most, Math.abs(z))
    }
    clearest.push(most)
  }
  return beat(made, fair, clearest, limit, marks.length, wins)
}

export const SOON = 30 * MINUTE
export interface After { loss: Three; win: Three;  sure: boolean;  luck: number;  which: Game[] }

export function afterLoss(games: readonly Game[]): After {
  const sittings: Game[][] = []
  let end = -Infinity
  for (const g of [...games].sort((a, b) => a.at - b.at)) {
    if (g.at - end > SOON) sittings.push([])
    sittings[sittings.length - 1]!.push(g)
    end = g.at + (g.took ?? 0)
  }
  const loss = none(), win = none(), which: Game[] = []
  for (const s of sittings) for (let i = 1; i < s.length; i++) {
    const before = place(s[i - 1]!)
    if (before === 1) continue
    (before === 2 ? loss : win)[place(s[i]!)]++
    if (before === 2) which.push(s[i]!)
  }
  if (total(loss) < FEWEST || total(win) < FEWEST) return { loss, win, sure: false, luck: 1, which }
  const less = win[0] / total(win) - loss[0] / total(loss), way = less < 0 ? -1 : 1
  const luck = Math.max(...[0, 1].map((left) => byOrder(sittings.filter((s) => s.length > 1 + left).map((s) => s.slice(0, s.length - left).map(place)), way)))
  return { loss, win, sure: luck <= FIRST && share(loss) < share(win), luck, which }
}

function byOrder(orders: number[][], way: 1 | -1): number {
  const next = random(20270101)
  const apart = () => {
    let l = 0, lw = 0, w = 0, ww = 0
    for (const s of orders) for (let i = 1; i < s.length; i++) if (s[i - 1] === 2) { l++; lw += +(s[i] === 0) } else if (s[i - 1] === 0) { w++; ww += +(s[i] === 0) }
    return l && w ? way * (ww / w - lw / l) : 0
  }
  const real = apart()
  let as = 1
  for (let n = 0; n < SHUFFLES; n++) {
    for (const s of orders) for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)), x = s[i]!; s[i] = s[j]!; s[j] = x }
    if (apart() >= real - 1e-9) as++
  }
  return as / (SHUFFLES + 1)
}

export const RUN = 3
const RUNS = Array.from({ length: 24 }, (_, h) => Array.from({ length: RUN }, (_, i) => (h + i) % 24))
export const ahead = (hours: readonly Three[]): Group | null => against(hours, RUNS)[0] ?? null

export interface Found {
  hours: Compared
  days: Compared
  colour: Compared
  speeds: Compared
  late: Compared
  openings: Compared[]
  after: Omit<After, 'which'>
}
export const WEEK = [1, 2, 3, 4, 5, 6, 0]
const each = (n: number) => Array.from({ length: n }, (_, i) => [i])
const NIGHT = 5 * 60 * MINUTE

export function judge(games: readonly Game[], c: Counts, clock: Clock = ownClock, offset = (at: number) => new Date(at).getTimezoneOffset() * MINUTE): Found {
  const day = (at: number) => Math.floor((at - offset(at) - NIGHT) / (24 * 60 * MINUTE))
  const marks = (of: readonly Game[], cell: (g: Game) => number, won = (g: Game) => g.result === 'won'): Mark[] => of.map((g) => ({ cell: cell(g), day: day(g.at), won: won(g) }))
  games = [...games].sort((a, b) => a.at - b.at)
  const { which: _, ...after } = afterLoss(games)
  return strict({
    hours: compareTimes(marks(games, (g) => clock(g.at)[0]), 24, RUNS, FIRST),
    days: compareTimes(marks(games, (g) => WEEK.indexOf(clock(g.at)[1])), 7, each(7)),
    colour: compare(marks(games, (g) => (g.white ? 0 : 1)), 2, [[0]]),
    speeds: compare(marks(games.filter((g) => g.speed && total(c.speeds[g.speed]) >= FEWEST), (g) => SPEEDS.indexOf(g.speed!)), SPEEDS.length, each(SPEEDS.length)),
    late: compare(marks(games.filter((g) => g.result !== 'drawn' && g.end !== 'other'), (g) => (g.result === 'lost' ? 0 : 1), (g) => g.end === 'time'), 2, [[0]]),
    openings: c.openings.map((o) => compare(marks(games.filter((g) => g.white === o.white), (g) => (g.opening === o.name ? 0 : 1)), 2, [[0]])),
    after,
  })
}

export function strict(is: Found): Found {
  const plain = (c: Compared): Compared => ({ ...c, best: null, worst: null, top: null }), many = is.openings.length
  const tried = ([['days', is.days.luck], ['colour', is.colour.luck], ['speeds', is.speeds.luck], ['late', is.late.luck], ['openings', Math.min(1, ...is.openings.map((o) => o.luck * many))]] as [keyof Found, number][]).sort((a, b) => a[1] - b[1])
  const first = tried.findIndex(([, luck], i) => luck * (tried.length - i) > LUCK), stop = first < 0 ? tried.length : first, kept = new Set(tried.slice(0, stop).map(([key]) => key))
  const one = (key: 'days' | 'colour' | 'speeds' | 'late') => (kept.has(key) ? is[key] : plain(is[key])), limit = LUCK / (tried.length - tried.findIndex(([key]) => key === 'openings'))
  return { ...is, days: one('days'), colour: one('colour'), speeds: one('speeds'), late: one('late'), openings: is.openings.map((o) => (kept.has('openings') && o.luck * many <= limit ? o : plain(o))) }
}

export const PLACES = 14
const UNITS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200]

export function unitFor(hours: readonly Three[]): number {
  const most = Math.max(...hours.map(total))
  return UNITS.find((u) => most / u <= PLACES + .5) ?? Math.ceil(most / PLACES)
}

export function inOrder(games: readonly Game[], hourOf = (at: number) => new Date(at).getHours()): number[][] | null {
  const hours: number[][] = Array.from({ length: 24 }, () => [])
  for (const g of [...games].sort((a, b) => a.at - b.at)) hours[hourOf(g.at)]!.push(place(g))
  return hours.some((h) => h.length > PLACES) ? null : hours
}

export function pawns(hours: readonly Three[], unit: number): number[][] {
  return hours.map((h) => {
    const all = total(h), n = Math.min(PLACES, Math.round(all / unit))
    if (!n) return []
    const exact = h.map((x) => (x * n) / all), whole = exact.map(Math.floor)
    const order = [0, 1, 2].sort((a, b) => exact[b]! - whole[b]! - (exact[a]! - whole[a]!))
    for (let i = 0, left = n - whole.reduce((a, b) => a + b, 0); i < left; i++) whole[order[i]!]!++
    return whole.flatMap((k, kind) => Array.from({ length: k }, () => kind))
  })
}
