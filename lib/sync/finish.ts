export const FINISH_REDIRECT_MS = 800

export type FinishPlan = { kind: 'go'; href: string; afterMs: number } | { kind: 'wait'; href: string }

export const FIND_REPORT_MS = 4000

export function reportHref(authed: boolean, reportId: string | null = null): string {
  if (!authed) return '/report'
  return reportId ? `/workbench/batch/${reportId}` : '/reports'
}

export function sameGamesReport(reports: { id: string; game_ids: string[] | null }[], ids: string[]): string | null {
  const asked = new Set(ids)
  return reports.find((r) => r.game_ids?.length === asked.size && r.game_ids.every((id) => asked.has(id)))?.id ?? null
}

export function reportOfGames(reports: { id: string; game_ids: string[] | null }[], ids: string[]): string | null {
  const job = new Set(ids)
  return reports.find((r) => r.game_ids?.some((id) => job.has(id)))?.id ?? null
}

export async function findReport(jobId: string, doFetch: (url: string, init: { signal: AbortSignal }) => Promise<Response>): Promise<string | null> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), FIND_REPORT_MS)
  try {
    const res = await doFetch(`/api/sync/report?jobId=${encodeURIComponent(jobId)}`, { signal: stop.signal })
    if (!res.ok) return null
    const { reportId } = (await res.json()) as { reportId?: unknown }
    return typeof reportId === 'string' ? reportId : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export function finishPlan(authed: boolean, touchedPuzzle: boolean, reportId: string | null = null): FinishPlan {
  const href = reportHref(authed, reportId)
  return touchedPuzzle ? { kind: 'wait', href } : { kind: 'go', href, afterMs: FINISH_REDIRECT_MS }
}
