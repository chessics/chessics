import { boardAt, type GameReplay } from '../games/replay'
import type { FinalBoard } from '../analyze/wall'
import type { Color, Result } from '../supabase/types'

export interface Moment {
  ply: number
  san: string
  board: string
  squares: [string, string] | null
  caption: string
  told: boolean
}

export interface TimelineGame {
  id: string
  opponent: string | null
  result: Result | null
  playedAt: string | null
  timeControl: string | null
  color: Color | null
  plies: number | null
  end: FinalBoard | null
  moment: Moment | null
}

export interface Timeline {
  games: TimelineGame[]
  marks: 'sudden' | 'habit' | null
  lead: { text: string; tag: string;  line?: string } | null
}

export const markedIn = (games: readonly Pick<TimelineGame, 'moment'>[]) => games.filter((g) => g.moment !== null).length

export const suddenIn = (t: Timeline) => (t.marks === null ? null : t.marks === 'sudden' ? markedIn(t.games) : 0)

const LEAST_DEPTH = 60

export function depthOf(games: readonly Pick<TimelineGame, 'plies' | 'moment'>[]): number {
  const lengths = games.map((g) => g.plies ?? 0).sort((a, b) => a - b)
  const most = lengths[Math.ceil(lengths.length * 0.9) - 1] ?? 0
  return Math.max(LEAST_DEPTH, most, ...games.map((g) => (g.moment ? g.moment.ply + 4 : 0)))
}

export function moveTicks(depth: number): number[] {
  const step = depth > 100 ? 20 : 10
  const out: number[] = []
  for (let move = step; move * 2 < depth * 0.95; move += step) out.push(move)
  return out
}

export function lineAt(x: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(x * count)))
}

export function lineNear(games: readonly Pick<TimelineGame, 'moment'>[], x: number, reach: number): number {
  const on = lineAt(x, games.length)
  const off = (i: number) => Math.abs(i + 0.5 - x * games.length)
  let near = games[on]?.moment ? on : -1
  games.forEach((g, i) => {
    if (g.moment && off(i) <= reach && (near < 0 || off(i) < off(near))) near = i
  })
  return near < 0 ? on : near
}

export function lineStep(games: readonly Pick<TimelineGame, 'moment'>[], i: number, key: string): number | null {
  const last = games.length - 1
  switch (key) {
    case 'ArrowLeft': case 'ArrowDown': return Math.max(0, i - 1)
    case 'ArrowRight': case 'ArrowUp': return Math.min(last, i + 1)
    case 'Home': return 0
    case 'End': return last
    case 'PageUp': return nextMarked(games, i, 1) ?? i
    case 'PageDown': return nextMarked(games, i, -1) ?? i
    default: return null
  }
}

export function nextMarked(games: readonly Pick<TimelineGame, 'moment'>[], i: number, by: 1 | -1): number | null {
  for (let k = i + by; k >= 0 && k < games.length; k += by) if (games[k].moment) return k
  return null
}

export function firstLine(games: readonly Pick<TimelineGame, 'moment'>[]): number {
  for (let i = games.length - 1; i >= 0; i--) if (games[i].moment?.told) return i
  return nextMarked(games, games.length, -1) ?? Math.max(0, games.length - 1)
}

export interface Shot {
  ply: number
  board: string
  last: [string, string] | null
  arrow: [string, string] | null
  ms: number
  quick?: boolean
}

const LEAD_IN = 4
const LAST_MOVES = 6
const MOVE_MS = 340
const RUN_MS = 900
const RUN_BOARDS = 24

export function story(game: Pick<TimelineGame, 'moment'>, replay: GameReplay | null | undefined): Shot[] | null {
  if (!replay) return null
  const at = (ply: number, ms = MOVE_MS): Shot[] => {
    const b = boardAt(replay, ply)
    return b ? [{ ...b, ply, arrow: null, ms }] : []
  }
  const through = (to: number): Shot[] => {
    const n = Math.min(RUN_BOARDS, Math.max(0, to))
    return Array.from({ length: n }, (_, k) => at(Math.floor((k * to) / n), Math.round(RUN_MS / RUN_BOARDS))).flat().map((s) => ({ ...s, last: null, quick: true }))
  }
  const m = game.moment
  if (!m) {
    const end = replay.sans.length
    return [...through(end - LAST_MOVES), ...Array.from({ length: LAST_MOVES + 1 }, (_, k) => at(end - LAST_MOVES + k)).flat()]
  }
  const before = m.ply - 1
  if (!m.squares || replay.boards[before] !== m.board || replay.sans[before] !== m.san) return null
  return [
    ...through(before - LEAD_IN),
    ...Array.from({ length: LEAD_IN + 1 }, (_, k) => at(before - LEAD_IN + k)).flat(),
    ...at(before, 1000).map((s) => ({ ...s, arrow: m.squares })),
    ...at(m.ply, 620).map((s) => ({ ...s, arrow: m.squares })),
    ...at(m.ply + 1, 1400),
  ]
}

export function reel(shots: Shot[] | null): Shot[] | null {
  const slip = shots?.findIndex((s) => s.arrow) ?? -1
  return shots && slip > 2 ? shots.slice(slip - 2) : shots
}

export const lineHref = (g: Pick<TimelineGame, 'id' | 'moment'>) =>
  `/games/${g.id}/review${g.moment ? `?chain=${g.moment.ply}` : ''}`

export function headlineDoor(text: string): { before: string; door: string; after: string } | null {
  const m = /^(.*?)(\d+ of your \d+ (?:games?|losses)|all \d+ of your losses)(.*)$/.exec(text) ?? /^(.*?)([Mm]ove \d+)(.*)$/.exec(text)
  return m ? { before: m[1]!, door: m[2]!, after: m[3]! } : null
}
