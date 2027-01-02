import { problemText } from '@/lib/insights/words'
import { SITE_NAMES, type Problem, type Site } from '@/lib/insights/read'
import type { Kind, Progress, Saved } from './read'

const NAMES: Record<Kind, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', daily: 'Daily', variant: 'Variants' }
export const kindName = (kind: Kind, site: Site) => (kind === 'daily' && site === 'lichess' ? 'Correspondence' : NAMES[kind])

export const ending = (result: Saved['result'], white: boolean) => `${result === 'won' ? 'Won' : result === 'lost' ? 'Lost' : 'Drew'} as ${white ? 'White' : 'Black'}`

export function left({ done, of }: Progress, from: number, took: number): string {
  if (!of || took < 4000 || done - from < 3 || done >= of) return ''
  const seconds = (of - done) * took / (done - from) / 1000
  return seconds < 20 ? 'A few seconds left' : seconds < 90 ? 'About a minute left' : `About ${Math.round(seconds / 60)} minutes left`
}

export const otherSite = (site: Site): Site => (site === 'lichess' ? 'chess.com' : 'lichess')
export function trouble(problem: Problem, site: Site, name: string): { what: string; then: string; other: boolean } {
  if (problem === 'none') return { what: `${name} has no games on ${SITE_NAMES[site]}.`, then: '', other: true }
  const [what, then] = problemText(problem, site, name)
  return problem === 'not_found' ? { what, then: 'Check the spelling.', other: true } : { what, then, other: false }
}

const say = (n: number) => n.toLocaleString('en-US')
export function counted(games: readonly Pick<Saved, 'kind'>[]): number {
  const usual = games.reduce((n, g) => n + (g.kind === 'variant' ? 0 : 1), 0)
  return usual || games.length
}
export function missing(variants: number, without: number, site: Site): string {
  const some = [
    variants ? `${say(variants)} ${variants === 1 ? 'variant' : 'variants'}` : '',
    without ? `${say(without)} ${without === 1 ? 'game' : 'games'} ${SITE_NAMES[site]} sent without moves` : '',
  ].filter(Boolean)
  return some.length ? `Left out: ${some.join(' and ')}.` : ''
}

export function busiest(games: readonly Pick<Saved, 'kind' | 'at'>[]): { games: number; at: number } | null {
  const days = new Map<number, { games: number; at: number }>()
  let most: { games: number; at: number } | null = null
  for (const g of games) {
    if (g.kind === 'daily') continue
    const d = new Date(g.at), key = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(), day = days.get(key) ?? { games: 0, at: g.at }
    day.games++
    days.set(key, day)
    if (day.games > (most?.games ?? 4)) most = day
  }
  return days.size > 1 ? most : null
}
export const mostInADay = (day: { games: number; at: number }) => `Most in one day: ${say(day.games)}, on ${new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(day.at)}.`

export function report(games: readonly Pick<Saved, 'kind'>[]): { ids: number[]; only: boolean } | null {
  const fit = games.flatMap((g, i) => (g.kind === 'blitz' || g.kind === 'rapid' ? [i] : []))
  return fit.length < 3 ? null : { ids: fit.slice(0, 10), only: fit.length < games.length }
}
