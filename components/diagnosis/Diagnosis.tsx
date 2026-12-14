'use client'

import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { takeFocusIfLost } from '@/components/training/focus'
import ChessBoard from '@/components/workbench/ChessBoard'
import {
  FADED_OPACITY,
  evidenceTiming,
  initialPhase,
  type EvidenceBoard,
  type EvidencePhase,
  type SourceRow,
} from '@/lib/diagnosis/finding'
import { scrollBehavior } from '@/lib/motion'
import type { ReportFinding } from '@/lib/report/report-finding'
import './diagnosis.css'

export const NO_FINDING =
  'No habit appeared in 3 or more games of this batch — analyze more games to confirm or clear one.'

interface DiagnosisProps {
  findings: ReportFinding[]
  reviewLinks: boolean
  sourcesNote?: string
  reducedMotion?: boolean
  initialTag?: string
  opponentsRemoved?: boolean
  defaultDoorOpen?: boolean
}

export default function Diagnosis({ findings, reviewLinks, sourcesNote, reducedMotion, initialTag, opponentsRemoved, defaultDoorOpen }: DiagnosisProps) {
  const [selected, setSelected] = useState(initialTag ?? findings[0]?.tag ?? null)
  const [doorOpen, setDoorOpen] = useState(defaultDoorOpen === true)
  const [hasSwitched, setHasSwitched] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const switchedRef = useRef(false)

  const finding = findings.find((f) => f.tag === selected) ?? findings[0] ?? null

  useEffect(() => {
    if (!switchedRef.current) return
    switchedRef.current = false
    takeFocusIfLost(headingRef.current, document.activeElement, document)
  }, [finding?.tag])

  if (!finding) {
    return (
      <section className="flex flex-col gap-1">
        <hr className="hairline" />
        <p className="text-sm py-3" style={{ color: 'var(--text-dim)' }}>
          {NO_FINDING}
        </p>
      </section>
    )
  }
  const others = findings.filter((f) => f.tag !== finding.tag)

  const show = (tag: string) => {
    switchedRef.current = true
    setHasSwitched(true)
    setSelected(tag)
    setDoorOpen(false)
    sectionRef.current?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : reducedMotion === false ? 'smooth' : scrollBehavior() })
  }

  return (
    <section
      ref={sectionRef}
      className="diagnosis-surface flex flex-col gap-5"
      aria-labelledby="diagnosis-finding"
      data-finding={finding.tag}
    >
      <hr className="hairline" />
      <div className="diagnosis-body">
        <div className="diagnosis-text flex flex-col gap-5">
          {finding.note && (
            <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
              {finding.note}
            </p>
          )}
          {finding.checked ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-4 flex-wrap">
                <p className="text-sm" style={{ color: 'var(--text-muted)' }} data-finding-label>
                  {finding.label}
                </p>
                <p className="text-sm font-mono" style={{ color: 'var(--text-muted)' }}>
                  {finding.status}
                </p>
              </div>
              <h2 id="diagnosis-finding" ref={headingRef} tabIndex={hasSwitched ? -1 : undefined} className={hasSwitched ? 'font-headline focus-landing' : 'font-headline'} style={{ fontSize: 26, lineHeight: 1.25, color: 'var(--text)', fontWeight: 500 }}>
                {finding.checked}
              </h2>
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-4 flex-wrap">
              <h2 id="diagnosis-finding" ref={headingRef} tabIndex={hasSwitched ? -1 : undefined} className={hasSwitched ? 'font-headline focus-landing' : 'font-headline'} style={{ fontSize: 28, lineHeight: 1.2, color: 'var(--text)', fontWeight: 500 }}>
                {finding.label}
              </h2>
              <p className="text-sm font-mono" style={{ color: 'var(--text-muted)' }}>
                {finding.status}
              </p>
            </div>
          )}

          <p className="text-lg" style={{ color: 'var(--text)', lineHeight: 1.6 }} data-claim>
            {finding.claim.map((s, i) => {
              const door = (text: string) => (
                <button
                  type="button"
                  className="diagnosis-door"
                  aria-expanded={doorOpen}
                  aria-controls="diagnosis-sources"
                  onClick={() => setDoorOpen((o) => !o)}
                >
                  {text}
                </button>
              )
              const lead = typeof s.door === 'string' && s.door !== '' && s.text.startsWith(s.door) ? s.door : null
              return (
                <span key={i}>
                  {i > 0 && ' '}
                  {lead !== null ? (
                    <>
                      {door(lead)}
                      {s.text.slice(lead.length)}
                    </>
                  ) : s.door ? (
                    door(s.text)
                  ) : (
                    s.text
                  )}
                </span>
              )
            })}
          </p>

          {finding.link && (
            <Link
              href={finding.link.href}
              className="diagnosis-link text-base w-fit"
              style={{ color: 'var(--brass)', textDecoration: 'underline', textUnderlineOffset: 3 }}
              data-finding-link
            >
              {finding.link.text}
            </Link>
          )}

          {doorOpen && (
            <Sources
              id="diagnosis-sources"
              rule={finding.rule}
              rows={finding.sources}
              reviewLinks={reviewLinks}
              note={sourcesNote}
              opponentsRemoved={opponentsRemoved}
            />
          )}
        </div>

        <div className="diagnosis-proof flex flex-col gap-5">
          <EvidenceGrid key={finding.tag} boards={finding.boards} reducedMotion={reducedMotion} />
          {finding.shownNote && (
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {finding.shownNote}
            </p>
          )}
        </div>

        {others.length > 0 && (
          <div className="diagnosis-others flex flex-col pt-2">
            <p className="text-sm pb-2" style={{ color: 'var(--text-dim)' }}>
              Also in these games
            </p>
            {others.map((o) => (
              <button key={o.tag} type="button" className="diagnosis-other" onClick={() => show(o.tag)}>
                <span className="diagnosis-other-label text-sm" style={{ color: 'var(--text-muted)' }}>
                  {o.label}
                </span>
                <span className="diagnosis-other-status text-xs font-mono" style={{ color: 'var(--text-dim)' }}>
                  {o.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function formatDate(iso: string, timeZone: string | undefined): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone })
}

const RESULT_WORD = { win: 'Won', loss: 'Lost', draw: 'Drew' } as const

function Sources({
  id,
  rule,
  rows,
  reviewLinks,
  note,
  opponentsRemoved,
}: {
  id: string
  rule: string
  rows: SourceRow[]
  reviewLinks: boolean
  note?: string
  opponentsRemoved?: boolean
}) {
  const timeZone = useDisplayTimeZone()
  const anyCounted = rows.some((r) => r.counted)
  return (
    <div id={id} className="flex flex-col" data-sources>
      <p className="text-sm pb-2" style={{ color: 'var(--text-muted)' }}>
        {rule}
      </p>
      {rows.map((r) => {
        const cells = (
          <>
            <span className="text-xs font-mono" style={{ width: 96, color: 'var(--text-dim)' }}>
              {r.playedAt ? formatDate(r.playedAt, timeZone) : 'Undated'}
            </span>
            <span className="text-sm flex-1 truncate" style={{ color: 'var(--text)', minWidth: 120 }}>
              {opponentsRemoved ? 'Name removed' : r.opponent ? `vs ${r.opponent}` : 'Unknown opponent'}
            </span>
            <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
              move {r.moveNumber}
            </span>
            <span className="text-sm" style={{ width: 40, color: 'var(--text-muted)' }}>
              {r.result ? RESULT_WORD[r.result] : '—'}
            </span>
            {anyCounted && (
              <span className="text-xs" style={{ width: 80, color: r.counted ? 'var(--brass)' : 'var(--text-dim)' }}>
                {r.counted ? 'counted' : 'not counted'}
              </span>
            )}
          </>
        )
        return reviewLinks ? (
          <Link key={r.key} href={`/games/${r.gameId}/review?chain=${r.rootPly}`} prefetch={false} className="diagnosis-source">
            {cells}
          </Link>
        ) : (
          <div key={r.key} className="diagnosis-source">
            {cells}
          </div>
        )
      })}
      {note && (
        <p className="text-sm pt-2" style={{ color: 'var(--text-dim)' }}>
          {note}
        </p>
      )}
    </div>
  )
}

export function EvidenceGrid({ boards, reducedMotion }: { boards: EvidenceBoard[]; reducedMotion?: boolean }) {
  const [phase, setPhase] = useState<EvidencePhase>(initialPhase(reducedMotion))
  const [reduced, setReduced] = useState<boolean | undefined>(reducedMotion)
  const gridRef = useRef<HTMLDivElement>(null)
  const readyCount = useRef(0)
  const [inView, setInView] = useState(false)

  const start = useCallback(() => {
    if (reduced !== false || !inView || readyCount.current < boards.length) return
    requestAnimationFrame(() => setPhase((p) => (p === 'idle' ? 'run' : p)))
  }, [reduced, inView, boards.length])

  useEffect(() => {
    if (reducedMotion !== undefined) return
    const matches = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setReduced(matches)
    if (matches) setPhase('final')
  }, [reducedMotion])

  useEffect(() => {
    start()
  }, [start])

  useEffect(() => {
    const el = gridRef.current
    if (!el || reduced !== false) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0.5 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduced])

  useEffect(() => {
    if (reduced !== false || !inView) return
    const t = window.setTimeout(() => setPhase((p) => (p === 'idle' ? 'run' : p)), 2500)
    return () => window.clearTimeout(t)
  }, [reduced, inView])

  const timing = evidenceTiming(boards.length, reduced === true)
  const style = {
    '--board-count': Math.max(1, boards.length),
    '--faded': FADED_OPACITY,
    '--arrow-in': `${timing.arrowInMs}ms`,
    '--fade-delay': `${timing.fadeDelayMs}ms`,
    '--fade-ms': `${timing.fadeMs}ms`,
  } as CSSProperties

  return (
    <div ref={gridRef} className="diagnosis-evidence" data-phase={phase} data-boards={boards.length} style={style}>
      {boards.map((b, i) => (
        <figure key={b.key} style={{ '--arrow-delay': `${timing.arrowDelaysMs[i]}ms` } as CSSProperties}>
          <div className="evidence-board" role="img" aria-label={b.label}>
            <ChessBoard
              fen={b.fen}
              orientation={b.orientation}
              size="100%"
              coordinates={false}
              viewOnly
              shapes={[{ orig: b.from, dest: b.to, brush: 'mistake' }]}
              onReady={() => {
                readyCount.current += 1
                start()
              }}
            />
          </div>
          {b.caption && <figcaption className="pt-1 text-xs text-text-muted">{b.caption}</figcaption>}
        </figure>
      ))}
    </div>
  )
}
