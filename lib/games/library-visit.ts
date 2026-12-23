const keyFor = (account?: string) => `chessics_library_visit${account ? `:${account}` : ''}`
export const VISIT_MS = 30 * 60_000

interface Visit {
  seen: number
  at: number
}

export function noteVisit(account?: string, now = Date.now()): number {
  const key = keyFor(account)
  let was: Visit | null = null
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Visit> | null
    if (typeof v?.seen === 'number' && typeof v.at === 'number') was = { seen: v.seen, at: v.at }
  } catch {
  }
  const seen = was === null ? now : now - was.at > VISIT_MS ? was.at : was.seen
  try {
    localStorage.setItem(key, JSON.stringify({ seen, at: now }))
  } catch {
  }
  return seen
}
