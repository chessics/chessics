import type { LibraryGame } from './read-accuracy'
import { openingFamily } from './player-lookup'

export type ResultFilter = 'all' | 'win' | 'loss' | 'draw'
export type ColorFilter = 'all' | 'white' | 'black'

export interface LibraryFilter {
  result: ResultFilter
  color: ColorFilter
  family: string
  search: string
}

export function filterGames<G extends LibraryGame>(games: readonly G[], f: LibraryFilter): G[] {
  const words = f.search.trim().toLowerCase()
  return games.filter(
    (g) =>
      (f.result === 'all' || g.result === f.result) &&
      (f.color === 'all' || g.user_color === f.color) &&
      (f.family === 'all' || openingFamily(g.opening_name ?? null) === f.family) &&
      (words === '' || `${g.opponent_username ?? ''}\n${g.opening_name ?? ''}`.toLowerCase().includes(words)),
  )
}

export function mergeGames<G extends LibraryGame>(stored: readonly G[], arrived: readonly G[]): G[] {
  if (arrived.length === 0) return [...stored]
  const seen = new Set(stored.map((g) => g.id))
  const extra = arrived.filter((g) => !seen.has(g.id) && seen.add(g.id))
  const at = (g: G) => (g.played_at ? Date.parse(g.played_at) : -Infinity)
  return [...stored, ...extra].sort((a, b) => at(b) - at(a) || a.id.localeCompare(b.id))
}

const DAY_MS = 86_400_000
export const OVERLAP_MS = DAY_MS

export function newGameIds(games: readonly LibraryGame[], arrived: ReadonlySet<string>, openedAt: number, seen: number | null): Set<string> {
  const ids = new Set<string>()
  for (const g of games) {
    const at = g.played_at ? Date.parse(g.played_at) : NaN
    if (g.is_analyzed || !Number.isFinite(at)) continue
    if ((arrived.has(g.id) && at > openedAt - OVERLAP_MS) || (seen !== null && at > seen)) ids.add(g.id)
  }
  return ids
}

export interface DayGroup<G> {
  key: string
  label: string
  tally: string | null
  dated: boolean
  games: G[]
}

const GAMES_PER_DAY = 2

export function libraryGroups<G extends LibraryGame>(games: readonly G[], timeZone: string | undefined, now: number | null): DayGroup<G>[] {
  const days = dayGroups(games, timeZone, now)
  return days.length > 3 && games.length < days.length * GAMES_PER_DAY ? dayGroups(games, timeZone, now, 'month') : days
}

export function dayGroups<G extends LibraryGame>(games: readonly G[], timeZone: string | undefined, now: number | null, by: 'day' | 'month' = 'day'): DayGroup<G>[] {
  const key = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone })
  const dated = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })
  const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone })
  const today = now === null ? null : key.format(now)
  const yesterday = now === null ? null : key.format(now - DAY_MS)

  const groups: DayGroup<G>[] = []
  for (const g of games) {
    const at = g.played_at ? Date.parse(g.played_at) : NaN
    const on = Number.isFinite(at) ? key.format(at) : 'undated'
    const near = on === 'undated' || on === today || on === yesterday
    const k = by === 'month' && !near ? on.slice(0, 7) : on
    let group = groups[groups.length - 1]
    if (group?.key !== k) {
      const label =
        k === 'undated' ? 'No date'
        : k === today ? 'Today'
        : k === yesterday ? 'Yesterday'
        : k.length === 7 ? `${month.format(at)}${today !== null && k.slice(0, 4) === today.slice(0, 4) ? '' : ` ${k.slice(0, 4)}`}`
        : today !== null && k.slice(0, 4) === today.slice(0, 4) ? day.format(at)
        : dated.format(at)
      group = { key: k, label, tally: null, dated: k.length === 7, games: [] }
      groups.push(group)
    }
    group.games.push(g)
  }
  for (const group of groups) {
    if (group.games.length < 2) continue
    const count = (r: LibraryGame['result']) => group.games.filter((g) => g.result === r).length
    const parts = [[count('win'), 'won'], [count('loss'), 'lost'], [count('draw'), 'drawn']] as const
    group.tally = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`).join(', ') || null
  }
  return groups
}
