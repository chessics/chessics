import type { Result, Color } from '@/lib/supabase/types'

export interface WaitingGame {
  id: string
  opponent: string | null
  result: Result | null
  playedAt: string | null
  timeControl: string | null
  color: Color | null
  analyzed?: boolean
}

interface StoredGame {
  id: string
  opponent_username: string | null
  result: Result | null
  played_at: string | null
  time_control: string | null
  user_color: Color | null
  is_analyzed?: boolean | null
}

export const waitingGame = (g: StoredGame): WaitingGame => ({
  id: g.id,
  opponent: g.opponent_username,
  result: g.result,
  playedAt: g.played_at,
  timeControl: g.time_control,
  color: g.user_color,
  analyzed: g.is_analyzed === true,
})

export function addWaiting(games: readonly WaitingGame[], arrived: readonly WaitingGame[]): WaitingGame[] {
  const at = (g: WaitingGame) => (g.playedAt ? Date.parse(g.playedAt) : Infinity)
  return [...arrived, ...games].sort((a, b) => at(b) - at(a) || 0).slice(0, MAX_BOARDS)
}

export interface FinalBoard {
  board: string
  last: [string, string] | null
}

export type BatchSize = 10 | 25 | 50 | 100

export const MAX_BOARDS = 100

export interface Place {
  x: number
  y: number
  side: number
}

interface Tile { col: number; row: number; span: number }

const PLAN: Record<BatchSize, { cols: number; spans: number[]; gap: number }> = {
  10: { cols: 4, spans: [2, 2], gap: 0.016 },
  25: { cols: 6, spans: [3, 2], gap: 0.013 },
  50: { cols: 8, spans: [3, 2, 2], gap: 0.01 },
  100: { cols: 11, spans: [4, 2, 2], gap: 0.008 },
}

function pack(size: BatchSize): Tile[] {
  const { cols, spans } = PLAN[size]
  const taken = Array.from({ length: cols }, () => Array<boolean>(cols).fill(false))
  const free = (col: number, row: number, span: number) => {
    if (col + span > cols || row + span > cols) return false
    for (let r = row; r < row + span; r++) for (let c = col; c < col + span; c++) if (taken[r][c]) return false
    return true
  }
  return Array.from({ length: size }, (_, i) => {
    const span = spans[i] ?? 1
    for (let row = 0; row < cols; row++) {
      for (let col = 0; col < cols; col++) {
        if (!free(col, row, span)) continue
        for (let r = row; r < row + span; r++) for (let c = col; c < col + span; c++) taken[r][c] = true
        return { col, row, span }
      }
    }
    throw new Error(`the wall of ${size} does not fit`)
  })
}

const packed = new Map<BatchSize, Tile[]>()
function tilesOf(size: BatchSize): Tile[] {
  let tiles = packed.get(size)
  if (!tiles) packed.set(size, (tiles = pack(size)))
  return tiles
}

export function places(size: BatchSize): Place[] {
  const { cols, gap } = PLAN[size]
  const step = (1 + gap) / cols
  return tilesOf(size).map(({ col, row, span }) => ({ x: col * step, y: row * step, side: span * step - gap }))
}

export function tileAt(size: BatchSize, x: number, y: number): number | null {
  const { cols } = PLAN[size]
  const col = Math.floor(x * cols)
  const row = Math.floor(y * cols)
  const i = tilesOf(size).findIndex((t) => col >= t.col && col < t.col + t.span && row >= t.row && row < t.row + t.span)
  return i < 0 ? null : i
}

export function step(size: BatchSize, i: number, key: string): number {
  const { cols } = PLAN[size]
  const t = tilesOf(size)[i]
  const to = (col: number, row: number) => tileAt(size, (col + 0.5) / cols, (row + 0.5) / cols) ?? i
  switch (key) {
    case 'ArrowLeft': return Math.max(0, i - 1)
    case 'ArrowRight': return Math.min(size - 1, i + 1)
    case 'ArrowUp': return to(t.col, t.row - 1)
    case 'ArrowDown': return to(t.col, t.row + t.span)
    case 'Home': return 0
    case 'End': return size - 1
    default: return i
  }
}

const PLURAL = { win: ['win', 'wins'], loss: ['loss', 'losses'], draw: ['draw', 'draws'] } as const

export function tally(games: readonly Pick<WaitingGame, 'result'>[]): { result: Result; words: string }[] {
  return (['win', 'loss', 'draw'] as const).flatMap((result) => {
    const n = games.filter((g) => g.result === result).length
    return n > 0 ? [{ result, words: `${n} ${PLURAL[result][n === 1 ? 0 : 1]}` }] : []
  })
}

export function dateSpan(games: readonly Pick<WaitingGame, 'playedAt'>[], timeZone?: string): string | null {
  const at = games.map((g) => Date.parse(g.playedAt ?? '')).filter(Number.isFinite)
  if (at.length === 0) return null
  const part = (ms: number, o: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleDateString('en-GB', { ...o, timeZone })
  const from = Math.min(...at)
  const to = Math.max(...at)
  const dayMonth = { day: 'numeric', month: 'short' } as const
  const sameYear = part(from, { year: 'numeric' }) === part(to, { year: 'numeric' })
  const end = part(to, sameYear ? dayMonth : { ...dayMonth, year: 'numeric' })
  if (part(from, dayMonth) === part(to, dayMonth) && sameYear) return end
  if (!sameYear) return `${part(from, { ...dayMonth, year: 'numeric' })} to ${end}`
  const sameMonth = part(from, { month: 'short' }) === part(to, { month: 'short' })
  return `${part(from, sameMonth ? { day: 'numeric' } : dayMonth)} to ${end}`
}
