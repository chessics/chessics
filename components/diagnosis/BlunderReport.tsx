'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { EvidenceGrid, Sources } from './Diagnosis'
import { countNoun } from '@/lib/count-noun'
import { scrollBehavior } from '@/lib/motion'
import { foldOthers, sliceById, sliceEvidence, type BlunderReport as Report, type Slice } from '@/lib/report/blunder-report'
import './diagnosis.css'
import './blunder-report.css'

interface Props {
  report: Report
  reviewLinks: boolean
  sourcesNote?: string
  reducedMotion?: boolean
  initialSlice?: string
  defaultDoorOpen?: boolean
}

export default function BlunderReport({ report, reviewLinks, sourcesNote, reducedMotion, initialSlice, defaultDoorOpen }: Props) {
  const [selected, setSelected] = useState(() => sliceById(report, initialSlice).id)
  const [doorOpen, setDoorOpen] = useState(defaultDoorOpen === true)
  const proofRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  const { open } = report
  const { shown: standing, folded } = foldOthers(report.others)
  const [unfolded, setUnfolded] = useState(() => folded.some((s) => s.id === selected))
  const slice = sliceById(report, selected)
  const atOpen = slice.id === open.id
  const { boards, sources } = sliceEvidence(report, slice)

  const show = (id: string) => {
    setSelected(id)
    setDoorOpen(false)
    requestAnimationFrame(() =>
      proofRef.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : scrollBehavior() })
    )
  }
  const back = () => {
    show(open.id)
    titleRef.current?.focus({ preventScroll: true })
  }

  const table = (title: string, rows: Slice[]) =>
    rows.length > 0 && (
      <div className="flex flex-col" role="group" aria-label={title}>
        <h3 className="text-sm pb-2" style={{ color: 'var(--text-dim)' }}>{title}</h3>
        {rows.map((s) => (
          <button key={s.id} type="button" className="diagnosis-other blunder-row" aria-pressed={slice.id === s.id} onClick={() => show(s.id)} data-slice={s.id}>
            <span className="diagnosis-other-label text-base">{s.label}</span>
            <span className="blunder-count font-mono text-base">{s.n}</span>
          </button>
        ))}
      </div>
    )

  return (
    <section className="diagnosis-surface flex flex-col gap-5" aria-labelledby="diagnosis-finding" data-finding={slice.id}>
      <hr className="hairline" />
      <div className="diagnosis-body">
        <div className="diagnosis-text flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-4 flex-wrap">
              <h2 id="diagnosis-finding" ref={titleRef} tabIndex={-1} className="font-headline focus-landing" style={{ fontSize: 28, lineHeight: 1.2, color: 'var(--text)', fontWeight: 500, scrollMarginTop: 24 }}>
                {open.label}
              </h2>
              <p className="text-sm font-mono" style={{ color: 'var(--text-muted)' }}>{open.status}</p>
            </div>
            <p className="text-lg" style={{ color: 'var(--text)', lineHeight: 1.6 }}>{open.sentence}</p>
            {open.pattern && <p className="text-lg" style={{ color: 'var(--text)', lineHeight: 1.6 }} data-pattern>{open.pattern}</p>}
            {report.pieces.length > 0 && (
              <p className="blunder-pieces text-base" style={{ color: 'var(--text-muted)' }} data-pieces>
                {report.pieces.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && <span aria-hidden="true"> · </span>}
                    <button type="button" className="diagnosis-door" aria-pressed={slice.id === s.id} onClick={() => show(s.id)} data-slice={s.id}>{s.label}</button>
                  </span>
                ))}
              </p>
            )}
          </div>
          {table('How it happened', report.how)}
        </div>

        <div ref={proofRef} className="diagnosis-proof blunder-proof flex flex-col gap-4">
          <div aria-live="polite" className="blunder-showing">
            {!atOpen && (
              <div className="flex items-baseline justify-between gap-x-4 gap-y-1 flex-wrap">
                <p className="text-base" style={{ color: 'var(--text)' }} data-showing>
                  {slice.label}
                  <span className="font-mono text-sm" style={{ color: 'var(--text-muted)' }}> {countNoun(slice.n, 'game')}</span>
                </p>
                <button type="button" className="diagnosis-door blunder-door text-sm" onClick={back}>
                  Back to {open.label.toLowerCase()}
                </button>
              </div>
            )}
            {slice.note && <p className="text-sm pt-1" style={{ color: 'var(--text-muted)' }}>{slice.note}</p>}
          </div>
          {boards.length > 0 && <EvidenceGrid key={slice.id} boards={boards} reducedMotion={reducedMotion} />}
          <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
            {boards.length > 0 && boards.length < slice.n && (
              <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{boards.length} of {slice.n} shown</p>
            )}
            <button type="button" className="diagnosis-door blunder-door text-sm" aria-expanded={doorOpen} aria-controls="diagnosis-sources" onClick={() => setDoorOpen((o) => !o)}>
              {doorOpen ? 'Hide the games' : slice.n === 1 ? 'See the game' : slice.n === 2 ? 'See both games' : `See all ${slice.n} games`}
            </button>
            {slice.link && (
              <Link href={slice.link.href} className="diagnosis-link text-sm" style={{ color: 'var(--brass)', textDecoration: 'underline', textUnderlineOffset: 3 }} data-finding-link>
                {slice.link.text}
              </Link>
            )}
          </div>
          {doorOpen && <Sources id="diagnosis-sources" rule={slice.rule} rows={sources} reviewLinks={reviewLinks} note={sourcesNote} />}
        </div>

        <div className="diagnosis-others flex flex-col gap-6 pt-2">
          <div className="flex flex-col gap-2">
            {table(report.othersTitle, unfolded ? [...standing, ...folded] : standing)}
            {folded.length > 0 && (
              <button type="button" className="diagnosis-door blunder-door text-sm w-fit" aria-expanded={unfolded} onClick={() => setUnfolded((v) => !v)}>
                {unfolded ? 'Show less' : `Show ${folded.length} more`}
              </button>
            )}
          </div>
          {table('When it happened', report.when)}
          {open.id !== report.all.id && (
            <button type="button" className="diagnosis-door blunder-door text-sm w-fit" aria-pressed={slice.id === report.all.id} onClick={() => show(report.all.id)} data-slice={report.all.id}>
              See {report.all.n === 1 ? 'the game' : `all ${report.all.n} games`} with a sudden blunder
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
