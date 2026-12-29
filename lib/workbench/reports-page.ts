import type { SupabaseClient } from '@supabase/supabase-js'
import { reportV2Enabled } from '@/lib/flags'
import { loadTimeline, type TimelineReport } from '@/lib/report/read-timeline'
import type { Timeline } from '@/lib/report/timeline'
import { loadWorkbenchReport, type WorkbenchReport } from './load'

export const LINES_WAIT_MS = 900

export interface ReportLines {
  id: string
  timeline: Timeline | null
  late: Promise<Timeline | null> | null
}

export async function loadReportsPage(
  supabase: SupabaseClient,
  userId: string,
  { verified, shown = null, wait = LINES_WAIT_MS }: {
    verified?: PromiseLike<unknown>
    shown?: string | null
    wait?: number
  } = {},
): Promise<{ report: WorkbenchReport; lines: ReportLines | null }> {
  const started = new Map<string, Promise<Timeline | null>>()
  const start = (id: string, report?: TimelineReport): Promise<Timeline | null> => {
    const held = started.get(id)
    if (held) return held
    const read = loadTimeline(supabase, userId, id, reportV2Enabled(), { report, verified }).catch((err) => {
      console.error('[reports] games:', err)
      return null
    })
    started.set(id, read)
    return read
  }
  if (shown) void start(shown)
  const report = await loadWorkbenchReport(supabase, userId, { verified, onLead: (row) => { if (!shown) void start(row.id, row) } })
  const lead = report.loadFailed ? null : report.latestBatch
  if (!lead) return { report, lines: null }

  const id = report.earlier.some((r) => r.id === shown) ? shown! : lead.id
  const read = start(id, id === lead.id ? lead : undefined)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = Symbol('late')
  const first = await Promise.race([read, new Promise<typeof late>((r) => { timer = setTimeout(() => r(late), wait) })])
  clearTimeout(timer)
  if (first === late) return { report, lines: { id, timeline: null, late: read } }
  return { report, lines: first && { id, timeline: first, late: null } }
}
