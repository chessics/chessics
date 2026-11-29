import type { Color } from '@/lib/supabase/types'
import { reviewClock } from '@/lib/review/clock-view'
import { winChance } from '@/lib/review/win-chance'
import type { ClockHeat, HeatBand, MaterialByPly, Track, TrackPoint } from './types'

export interface TrackMove {
  ply_number: number
  san: string
  eval_before: number | null
  eval_after: number | null
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const sided = (color: Color | null): color is Color => color === 'white' || color === 'black'

export function totalPlies(moves: readonly { ply_number: number }[]): number {
  let n = 0
  for (const m of moves) if (Number.isInteger(m.ply_number) && m.ply_number > n) n = m.ply_number
  return n
}

export function positionValue(cpWhite: number, userColor: Color): number {
  const user = userColor === 'white' ? cpWhite : -cpWhite
  return (winChance(user) - 50) / 50
}

export function positionTrack(moves: readonly TrackMove[], userColor: Color | null): Track | null {
  if (!sided(userColor)) return null
  const byPly = new Map<number, TrackMove>()
  for (const m of moves) if (Number.isInteger(m.ply_number) && m.ply_number >= 1 && !byPly.has(m.ply_number)) byPly.set(m.ply_number, m)
  const n = totalPlies(moves)
  const points: TrackPoint[] = []
  const first = byPly.get(1)
  if (first && finite(first.eval_before)) points.push({ ply: 0, value: positionValue(first.eval_before, userColor) })
  for (let ply = 1; ply <= n; ply++) {
    const cp = byPly.get(ply)?.eval_after
    if (finite(cp)) points.push({ ply, value: positionValue(cp, userColor) })
  }
  return points.length > 0 ? { kind: 'position', points } : null
}

export interface TimeBar extends TrackPoint {
  heat: HeatBand | null
}

export interface TimeTrack extends Track {
  kind: 'time'
  points: TimeBar[]
}

export function timeTrack(input: {
  pgn: string | null | undefined
  moves: readonly { ply_number: number; san: string }[]
  userColor: Color | null
  heat?: ClockHeat | null
}): TimeTrack | null {
  const { pgn, moves, userColor, heat } = input
  if (!sided(userColor)) return null
  const clock = reviewClock(pgn, moves)
  if (!clock) return null
  const parity = userColor === 'white' ? 1 : 0
  const own = Array.from(clock.spent)
    .filter(([ply, ms]) => ply % 2 === parity && finite(ms) && ms >= 0)
    .sort((a, b) => a[0] - b[0])
  if (own.length === 0) return null
  const longest = Math.max(...own.map(([, ms]) => ms))
  const points = own.map(([ply, ms]) => ({
    ply,
    value: longest > 0 ? Math.sqrt(ms / longest) : 0,
    heat: heat ? heat(ply) : null,
  }))
  return { kind: 'time', points }
}

export const MATERIAL_CLAMP = 10

export function materialTrack(material: MaterialByPly | null | undefined, plies: number, userColor: Color | null): Track | null {
  if (!material || !sided(userColor)) return null
  const points: TrackPoint[] = []
  for (let ply = 0; ply <= plies; ply++) {
    const m = material(ply)
    if (!m || !finite(m.white) || !finite(m.black)) continue
    const diff = userColor === 'white' ? m.white - m.black : m.black - m.white
    points.push({ ply, value: Math.max(-MATERIAL_CLAMP, Math.min(MATERIAL_CLAMP, diff)) / MATERIAL_CLAMP })
  }
  return points.length > 0 ? { kind: 'material', points } : null
}

export function trackSegments<P extends TrackPoint>(points: readonly P[]): P[][] {
  const sorted = [...points].sort((a, b) => a.ply - b.ply)
  const runs: P[][] = []
  for (const p of sorted) {
    const run = runs[runs.length - 1]
    if (run && p.ply === run[run.length - 1].ply + 1) run.push(p)
    else runs.push([p])
  }
  return runs
}

export function valueY(value: number, height: number): number {
  const v = Math.max(-1, Math.min(1, value))
  return ((1 - v) / 2) * height
}

export function trackPath(points: readonly TrackPoint[], height: number, step = false): string {
  const out: string[] = []
  for (const run of trackSegments(points)) {
    const y = (p: TrackPoint) => valueY(p.value, height).toFixed(2)
    if (run.length === 1) {
      const p = run[0]
      out.push(`M${Math.max(0, p.ply - 0.5)} ${y(p)} H${p.ply + 0.5}`)
      continue
    }
    let d = `M${run[0].ply} ${y(run[0])}`
    for (let i = 1; i < run.length; i++) d += step ? ` H${run[i].ply} V${y(run[i])}` : ` L${run[i].ply} ${y(run[i])}`
    out.push(d)
  }
  return out.join(' ')
}

export function plyX(ply: number, plies: number): number {
  if (plies <= 0) return 0
  return (Math.max(0, Math.min(plies, ply)) / plies) * 100
}

export function moveX(ply: number, plies: number): number {
  if (plies <= 0) return 0
  return (Math.max(0, Math.min(plies, ply - 0.5)) / plies) * 100
}

export const TRACK_SOURCE: Record<Track['kind'], string> = {
  position:
    "Engine evaluations from this game's stored analysis, turned to your side and drawn as your chance of winning; the engine's depth is not stored with them.",
  time: 'Your clock as the game file recorded it, one bar per move you made.',
  material: 'Pieces counted from the board after every move, yours against your opponent’s.',
}

export function timeSource(heated: boolean): string {
  return heated
    ? 'Your clock as the game file recorded it, one bar per move you made, shaded by how long you took against your usual time in this game.'
    : TRACK_SOURCE.time
}

export function trackArea(points: readonly TrackPoint[], height: number, step = false): string {
  const mid = (height / 2).toFixed(2)
  return trackSegments(points)
    .map(run => {
      const line = trackPath(run, height, step)
      const first = run.length === 1 ? Math.max(0, run[0].ply - 0.5) : run[0].ply
      const last = run.length === 1 ? run[0].ply + 0.5 : run[run.length - 1].ply
      return `M${first} ${mid} ${line.replace(/^M/, 'L')} L${last} ${mid} Z`
    })
    .join(' ')
}

const TRACK_WORDS: Record<Track['kind'], string> = {
  position: 'your position',
  time: 'your time per move',
  material: 'the material',
}

export function tracksSummary(kinds: readonly Track['kind'][]): string {
  const words = kinds.map(k => TRACK_WORDS[k])
  if (words.length === 0) return ''
  const count = ['one track', 'two tracks', 'three tracks'][words.length - 1]
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
  return `The game drawn as ${count}: ${list}.`
}
