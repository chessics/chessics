import type { Site } from './games'

export type SoloRoute =
  | { at: 'start' }
  | { at: 'paste' }
  | { at: 'example' }
  | { at: 'games'; site: Site; name: string }
  | { at: 'game'; site: Site; name: string; id: string }

export const SOLO_PATH = '/game-review'

export function readRoute(search: string): SoloRoute {
  const q = new URLSearchParams(search)
  const site: Site = q.get('site') === 'lichess' ? 'lichess' : 'chess_com'
  const name = (q.get('player') ?? '').trim()
  const id = q.get('game') ?? ''
  if (name) return /^[A-Za-z0-9-]{1,40}$/.test(id) ? { at: 'game', site, name, id } : { at: 'games', site, name }
  return q.has('example') ? { at: 'example' } : q.has('paste') ? { at: 'paste' } : { at: 'start' }
}

export function routeHref(route: SoloRoute): string {
  if (route.at === 'start') return SOLO_PATH
  if (route.at === 'paste' || route.at === 'example') return `${SOLO_PATH}?${route.at}`
  const q = new URLSearchParams({ site: route.site, player: route.name })
  if (route.at === 'game') q.set('game', route.id)
  return `${SOLO_PATH}?${q}`
}
