'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import Lines from '@/components/reports/Lines'
import { useTimeline } from '@/components/reports/use-timeline'
import { countNoun } from '@/lib/count-noun'
import { lineAt, lineNear, suddenIn } from '@/lib/report/timeline'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import type { ReportRow } from '@/lib/workbench/report-choice'
import '@/components/reports/reports.css'

const FIRST = 6
const REACH = 14

function formatDate(iso: string, timeZone: string | undefined): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })
}

function Row({ report, widest, shown, onShow }: { report: ReportRow; widest: number; shown: boolean; onShow: (id: string, first: number | null) => void }) {
  const timeZone = useDisplayTimeZone()
  const ref = useRef<HTMLLIElement>(null)
  const run = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  const [at, setAt] = useState<number | null>(null)
  const count = report.game_count ?? 0
  const date = formatDate(report.generated_at, timeZone)
  const { read } = useTimeline(report.id, near)
  const timeline = read && read !== 'failed' ? read : null
  const games = timeline?.games ?? null
  const sudden = timeline && suddenIn(timeline)

  useEffect(() => {
    if (!ref.current || near) return
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true) }, { rootMargin: '200px' })
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [near])

  const onMove = (e: PointerEvent) => {
    if (!games?.length || !run.current || e.pointerType !== 'mouse') return
    const box = run.current.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    setAt(x >= 0 && x < 1 ? lineAt(x, games.length) : null)
  }

  const onPress = (e: MouseEvent) => {
    const box = run.current?.getBoundingClientRect()
    const x = box && e.detail > 0 ? (e.clientX - box.left) / box.width : -1
    onShow(report.id, at ?? (box && games?.length && x >= 0 && x < 1 ? lineNear(games, x, (REACH / box.width) * games.length) : null))
  }

  return (
    <li ref={ref} className="earlier-report" data-shown={shown ? '' : undefined}>
      <button
        type="button"
        className="earlier-report-show"
        aria-label={`Show the ${countNoun(count, 'game')} of ${date}`}
        aria-current={shown || undefined}
        onPointerMove={onMove}
        onPointerLeave={() => setAt(null)}
        onClick={onPress}
      />
      <span className="earlier-report-date">{date}</span>
      <span className="earlier-report-count" data-said={sudden !== null ? '' : undefined}>{countNoun(count, 'game')}</span>
      <span className="earlier-report-lines">
        <span ref={run} className="earlier-report-run" style={{ width: `${Math.max(0.04, count / widest) * 100}%` }}>
          {read !== 'failed' && <Lines games={games} count={count} now={at} />}
        </span>
      </span>
      <span className="earlier-report-sudden">{sudden !== null ? <><b>{sudden}</b> of {count}<span className="sr-only"> games with a sudden blunder</span></> : null}</span>
      <Link href={`/workbench/batch/${report.id}`} prefetch={false} className="report-link earlier-report-open" aria-label={`Open the report of ${date}`}>Open</Link>
    </li>
  )
}

export default function EarlierReports({ reports, shown = null, onShow }: {
  reports: readonly ReportRow[]
  shown?: string | null
  onShow: (id: string, first: number | null) => void
}) {
  const [all, setAll] = useState(false)
  if (reports.length === 0) return null
  const widest = Math.max(1, ...reports.map((r) => r.game_count ?? 0))
  const listed = all ? reports : reports.slice(0, FIRST)
  return (
    <section aria-labelledby="earlier-reports" className="earlier-reports">
      <div className="earlier-reports-head">
        <h2 id="earlier-reports">Earlier reports</h2>
        <p aria-hidden="true">Sudden blunders</p>
      </div>
      <ul>
        {listed.map((r) => <Row key={r.id} report={r} widest={widest} shown={r.id === shown} onShow={onShow} />)}
      </ul>
      {listed.length < reports.length && (
        <button type="button" className="report-link" onClick={() => setAll(true)}>Show all {reports.length}</button>
      )}
      <p className="earlier-reports-note">One-game analyses are on that game’s review in your game library.</p>
    </section>
  )
}
