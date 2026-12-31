'use client'

import { createElement, useEffect, useRef, type CSSProperties } from 'react'
import { ROOT_PLY } from './boardTimeline'
import story from './data/story.json'
import s from './returns.module.css'
import shared from './story.module.css'
import StaticBoard from './StaticBoard'
import { useMedia, useProgress, useReducedMotion, useReducedFade, UNPINNED_QUERY } from './hooks'
import { bindReturns, onSquare } from './returnPainter'
import { CALENDAR_DAYS, moves, returnFrame, REVIEW_GAPS, shortFrame, SPAN, visits } from './returnSchedule'

const LINES = [
  `A position you miss returns in ${REVIEW_GAPS[0]} days.`,
  'Get it right and you’ll see it in a week.',
  'Right twice and it waits two weeks.',
  'Right three times and it’s learned.',
]

const COMPACT_PHONE = '(max-width: 500px) and (min-height: 560px)'
const roles = { k: 'king', q: 'queen', r: 'rook', n: 'knight', b: 'bishop', p: 'pawn' }
const empty = '8/8/8/8/8/8/8/8'
const fork = ['e6', 'c6'].map((to) => ({ from: moves.reply.to, to, kind: 'played' as const }))

function Headline({ reduced }: { reduced: boolean }) {
  return (
    <h2 id="returns-title" className={s.returnsTitle} data-fade="">
      <span className={reduced ? undefined : shared.srOnly}>It comes back.</span>
      <span className={s.words} aria-hidden="true">
        It <span className={s.verb} data-verb="">
          <span data-ending="">won’t </span>come<span data-suffix="">s</span>
        </span><span data-back=""> back.</span>
      </span>
    </h2>
  )
}

function Position() {
  return (
    <div data-hand="" data-fade="" className={s.hand} aria-hidden="true">
      <div data-slot="" className={s.slot} />
      <div data-tile="" className={s.tile}>
        <div data-lift="" className={s.lift} />
        <div className={`cg-wrap board-placeholder ${s.pieces}`}>
          <svg viewBox="0 0 8 8" className={s.dusk} fill="none" stroke="currentColor" strokeWidth="1.04">
            {[0, 1, 2].map((i) => (
              <rect key={i} data-ring={i} x={i + .5} y={i + .5} width={7 - 2 * i} height={7 - 2 * i} />
            ))}
            <path data-ring="3" d="M3 3h2v1H4v1H3Z" stroke="none" fill="currentColor" />
          </svg>
          {(['played', 'held'] as const).map((kind) => (
            <div key={kind} data-highlight={kind} className={s.highlight}>
              <span style={{ transform: onSquare(moves[kind].from) }} />
              <span style={{ transform: onSquare(moves[kind].to) }} />
            </div>
          ))}
          {story.pieces.map(({ squares, type, color }) => {
            const square = squares[ROOT_PLY]
            if (!square) return null
            return createElement('piece', {
              key: square, 'data-square': square,
              className: `${color === 'w' ? 'white' : 'black'} ${roles[type as keyof typeof roles]}`,
              style: { transform: onSquare(square), willChange: 'auto' },
            })
          })}
        </div>
        <div className={s.overlay} data-fork="">
          <StaticBoard fen={empty} orientation="black" arrows={fork} />
        </div>
        <StaticBoard fen={empty} orientation="black" coords className={s.overlay} />
      </div>
    </div>
  )
}

function Calendar() {
  return (
    <>
      {Array.from({ length: CALENDAR_DAYS }, (_, i) => {
        const day = i + 1
        const visit = visits.find((v) => v.day === day)
        return (
          <div key={day} className={s.calDay} data-day={day}>
            {!visit && <span data-past={day} className={s.past} />}
            <span className={s.calNum}>{day}</span>
            {visit && (
              <div className={s.result} data-answer={visit.move.san}>
                <span className={s.calNum}>{day}</span>
                <span className={s.notation}>{visit.move.san}</span>
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}

export default function ReturnSection() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const calendar = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const short = useMedia(UNPINNED_QUERY)
  const compact = useMedia(COMPACT_PHONE)
  const unpinned = short && !compact
  useReducedFade(section, reduced)
  const frame = useRef(returnFrame(0))
  const painter = useRef<ReturnType<typeof bindReturns> | undefined>(undefined)

  useEffect(() => {
    const el = stage.current!
    const measure = () => {
      painter.current = bindReturns(el)
      painter.current.paint(frame.current)
    }
    frame.current = returnFrame(reduced ? 1 : 0)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    observer.observe(calendar.current!)
    observer.observe(el.querySelector('[data-hand]')!)
    observer.observe(el.querySelector('ol')!)
    observer.observe(el.querySelector('[data-ending]')!)
    return () => observer.disconnect()
  }, [reduced, unpinned])

  useProgress(unpinned ? calendar : section, ({ pinned, enter, vh }) => {
    const draw = painter.current
    if (!draw) return
    frame.current = unpinned ? shortFrame(enter, vh, draw.rowHeight) : returnFrame(pinned, enter)
    draw.paint(frame.current)
  }, !reduced)

  return (
    <section ref={section} className={s.returns} style={{ '--span': `${SPAN}px` } as CSSProperties} data-section="returns" aria-labelledby="returns-title">
      <div ref={stage} className={s.returnsStage}>
        <Position />
        <div className={s.schedule}>
          <Headline reduced={reduced} />
          <ol className={s.returnsLines} data-fade="">
            {LINES.map((line, i) => (
              <li key={line} data-rule={i}>
                {line}{i === LINES.length - 1 && <span className={s.conclusion}> It won’t come back.</span>}
              </li>
            ))}
          </ol>
          <div className={s.calendar} data-fade="" aria-hidden="true">
            <div ref={calendar} className={s.calGrid}><Calendar /></div>
            <p className={s.calNote}>Move 9 from the game above. <span>An example over four weeks.</span></p>
          </div>
        </div>
      </div>
      <p className={shared.srOnly}>In this four-week example, Black plays 9…Nxd5 on day 1. White replies 10.exd5, forking the bishop and knight. On days 4, 11 and 25, Black finds 9…Bxd5. The position is learned and won’t come back.</p>
    </section>
  )
}
