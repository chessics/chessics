export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function boardAnimation(durationMs: number): { enabled: boolean; duration: number } {
  return prefersReducedMotion() ? { enabled: false, duration: 0 } : { enabled: true, duration: durationMs }
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

export function onReducedMotion(stop: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  const changed = () => {
    if (query.matches) stop()
  }
  if (!query.addEventListener) {
    query.addListener?.(changed)
    return () => query.removeListener?.(changed)
  }
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
