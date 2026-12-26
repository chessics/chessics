import { pref, subscribePrefs } from '@/lib/settings/store'
import type { Prefs } from '@/lib/settings/prefs'

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  if (pref('motion') === 'reduce') return true
  if (typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const SPEED: Record<Prefs['speed'], number> = { off: 0, fast: 0.55, normal: 1, slow: 1.8 }

export function slideMs(durationMs: number): number {
  return prefersReducedMotion() ? 0 : Math.round(durationMs * SPEED[pref('speed')])
}

export function boardAnimation(durationMs: number): { enabled: boolean; duration: number } {
  const duration = slideMs(durationMs)
  return duration === 0 ? { enabled: false, duration: 0 } : { enabled: true, duration }
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

export function onReducedMotion(stop: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const changed = () => {
    if (prefersReducedMotion()) stop()
  }
  const inSettings = subscribePrefs(changed)
  if (typeof window.matchMedia !== 'function') return inSettings
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (!query.addEventListener) {
    query.addListener?.(changed)
    return () => {
      inSettings()
      query.removeListener?.(changed)
    }
  }
  query.addEventListener('change', changed)
  return () => {
    inSettings()
    query.removeEventListener('change', changed)
  }
}
