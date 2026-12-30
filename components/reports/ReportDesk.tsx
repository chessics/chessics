'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import EarlierReports from '@/components/workbench/EarlierReports'
import { countNoun } from '@/lib/count-noun'
import { prefersReducedMotion } from '@/lib/motion'
import { headlineDoor } from '@/lib/report/timeline'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { findingHref } from '@/lib/workbench/finding-link'
import type { ReportRow } from '@/lib/workbench/report-choice'
import type { ReportLines } from '@/lib/workbench/reports-page'
import ReportStage from './ReportStage'
import { SentLines, useTimeline } from './use-timeline'

function OlderReport({ report, first, onBack }: { report: ReportRow; first: number | null; onBack: () => void }) {
  const timeZone = useDisplayTimeZone()
  const { read } = useTimeline(report.id)
  const count = report.game_count ?? 0
  const lead = read && read !== 'failed' ? read.lead : null
  const door = lead && headlineDoor(lead.text)
  return (
    <ReportStage reportId={report.id} count={count} first={first}>
      <h1 className="report-title">Reports</h1>
      <h2 className="report-headline" data-long={lead && lead.text.length > 60 ? '' : undefined}>
        {door ? (
          <>{door.before}<Link href={findingHref(report.id, lead!.tag)} prefetch={false}>{door.door}</Link>{door.after}</>
        ) : lead?.text ?? `Your report on ${countNoun(count, 'game')}.`}
      </h2>
      {lead?.line && <p className="report-line-under">{lead.line}</p>}
      <p className="report-meta" data-older="">
        Report of {new Date(report.generated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })}
      </p>
      <div className="report-actions">
        <Link href={`/workbench/batch/${report.id}`} className="editorial-action">Open the report</Link>
        <button type="button" className="report-link" onClick={onBack}>Back to the newest report</button>
      </div>
    </ReportStage>
  )
}

export default function ReportDesk({ earlier, lines = null, children }: { earlier: readonly ReportRow[];  lines?: ReportLines | null;  children: ReactNode }) {
  const id = useSearchParams()?.get('report') ?? null
  const [pressed, setPressed] = useState<{ id: string; first: number | null } | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const older = earlier.find((r) => r.id === id)
  const first = pressed?.id === id ? pressed.first : null
  const olderId = older?.id ?? null
  const was = useRef(olderId)
  useEffect(() => {
    if (was.current === olderId) return
    was.current = olderId
    const title = top.current?.querySelector('h2')
    title?.setAttribute('tabindex', '-1')
    title?.focus({ preventScroll: true })
  }, [olderId])
  const show = (next: { id: string; first: number | null } | null) => {
    setPressed(next)
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('report', next.id)
    else url.searchParams.delete('report')
    if (url.href !== window.location.href) window.history.pushState(null, '', url)
    top.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <SentLines.Provider value={lines}>
      <div ref={top} className="report-top">
        {older ? <OlderReport key={`${older.id}:${first}`} report={older} first={first} onBack={() => show(null)} /> : children}
      </div>
      <EarlierReports reports={earlier} shown={olderId} onShow={(next, line) => show({ id: next, first: line })} />
    </SentLines.Provider>
  )
}
