'use client'

import { useCallback, useEffect, useRef } from 'react'
import proof from './data/proof.json'
import s from './returns.module.css'
import shared from './story.module.css'
import StaticBoard from './StaticBoard'
import { useMedia, useProgress, useReducedMotion, useReducedFade, tween, UNPINNED_QUERY } from './hooks'
import { range, easeInOut } from './progress'
import { REVIEW_GAPS, schedule, type Stamp } from './returnSchedule'

const DAYS = 28
const LINES = [
  'Miss a position, and it comes back in 3 days.',
  'Get it right, and it comes back in a week.',
  'Right again, and it waits two weeks.',
  'Right a third time, and it is retired.',
]
const CARD_STOPS = schedule[0].days
const byDay = new Map<number, Stamp>()
schedule.forEach((p) => p.stamps.forEach((st) => byDay.set(st.day, st)))

function cardAt(c: number): { drop: number; stop: number; retired: number } {
  let stop = -1
  CARD_STOPS.forEach((d, i) => { if (c >= d) stop = i })
  if (stop < 0) return { drop: 0, stop: 0, retired: 0 }
  const dt = c - CARD_STOPS[stop]
  const last = stop === CARD_STOPS.length - 1
  let drop = easeInOut(Math.min(1, dt / 0.45))
  if (dt > 1.3) drop = 1 - easeInOut(Math.min(1, (dt - 1.3) / 0.7))
  return { drop, stop, retired: last ? range(dt, 0.5, 0.9) : 0 }
}

export default function ReturnSection() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const cells = useRef<Array<HTMLElement | null>>([])
  const lines = useRef<Array<HTMLLIElement | null>>([])
  const geo = useRef<{ key: string; home: DOMRect | null; cells: DOMRect[] }>({ key: '', home: null, cells: [] })
  const calRef = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const unpinned = useMedia(UNPINNED_QUERY)
  useReducedFade(section, reduced)

  useEffect(() => {
    const reset = () => { geo.current.key = '' }
    window.addEventListener('resize', reset)
    return () => window.removeEventListener('resize', reset)
  }, [])

  const apply = useCallback((c: number, enter: number, withCard: boolean) => {
    const el = stage.current
    const cd = card.current
    if (!el || !cd) return
    el.style.setProperty('--enter', enter.toFixed(3))
    if (withCard) {
      const key = `${window.innerWidth}x${window.innerHeight}`
      if (geo.current.key !== key) {
        cd.style.transform = 'none'
        const base = el.getBoundingClientRect()
        const rel = (r: DOMRect) => new DOMRect(r.left - base.left, r.top - base.top, r.width, r.height)
        geo.current = { key, home: rel(cd.getBoundingClientRect()), cells: cells.current.map((x) => rel(x!.getBoundingClientRect())) }
      }
      const { home, cells: rects } = geo.current
      const { drop, stop, retired } = cardAt(c)
      if (home && rects.length) {
        const target = rects[CARD_STOPS[stop]]
        const k = target.width / home.width
        const dx = (target.left - home.left) * drop
        const dy = (target.top - home.top) * drop
        const lift = Math.sin(Math.PI * drop) * -18
        cd.style.transform = `translate3d(${dx.toFixed(1)}px, ${(dy + lift).toFixed(1)}px, 0) scale(${(1 + (k - 1) * drop).toFixed(4)})`
      }
      cd.style.setProperty('--retired', retired.toFixed(3))
    }
    cells.current.forEach((cell, d) => {
      if (!cell) return
      const st = byDay.get(d)
      const own = CARD_STOPS.indexOf(d)
      const at = own >= 0 && withCard ? d + 0.42 : d
      cell.style.setProperty('--stamp', range(c, at, at + 0.3).toFixed(3))
      cell.style.setProperty('--today', c >= d && c < d + 1 ? '1' : '0')
      if (st && own < 0) cell.dataset.kind = st.kind
    })
    const active = c < REVIEW_GAPS[0] ? 0 : c < REVIEW_GAPS[0] + REVIEW_GAPS[1] ? 1 : c < CARD_STOPS[3] ? 2 : 3
    lines.current.forEach((ln, i) => { if (ln) ln.dataset.on = String(i === active) })
  }, [])

  const height = useRef(0)
  useProgress(section, (p) => {
    if (!height.current || geo.current.key === '') height.current = section.current?.offsetHeight ?? 0
    const span = Math.max(1, height.current - p.vh)
    const top = p.enter < 1 ? (1 - p.enter) * p.vh : -p.pinned * span
    const t = range(-top, -0.22 * p.vh, span * 0.92)
    apply(-1.2 + (DAYS + 1.6) * t, range(p.enter, 0.45, 0.9), true)
  }, !reduced && !unpinned)

  useEffect(() => {
    if (!unpinned || reduced || !calRef.current) return
    let cancel = () => {}
    apply(-1.2, 1, false)
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return
      io.disconnect()
      cancel = tween(5200, (t) => apply(-1.2 + (DAYS + 1.6) * t, 1, false))
    }, { threshold: 0.5 })
    io.observe(calRef.current)
    return () => { io.disconnect(); cancel() }
  }, [unpinned, reduced, apply])

  return (
    <section ref={section} className={s.returns} data-section="returns" aria-labelledby="returns-title">
      <div ref={stage} className={s.returnsStage}>
        <div className={s.returnsHead}>
          <h2 id="returns-title" className={s.returnsTitle} data-fade="">It comes back.</h2>
          <ol className={s.returnsLines}>
            {LINES.map((l, i) => (
              <li key={i} ref={(el) => { lines.current[i] = el }} data-line={i} data-on={i === 0 || undefined} data-fade="">
                <i aria-hidden="true" />{l}
              </li>
            ))}
          </ol>
        </div>

        <div ref={calRef} className={s.calendar} aria-hidden="true">
          <div className={s.calGrid}>
            {Array.from({ length: DAYS }, (_, d) => {
              const st = byDay.get(d)
              const pos = st ? proof.boards[st.position] : null
              return (
                <i key={d} ref={(el) => { cells.current[d] = el }} className={s.calDay} data-kind={st?.kind} data-own={st?.position === 0 || undefined}>
                  <span className={s.calNum}>{d + 1}</span>
                  {pos && (
                    <span className={s.calStamp}>
                      <StaticBoard fen={pos.fen} orientation={pos.orientation as 'white' | 'black'} />
                      {st?.kind === 'retired' && <b>Retired</b>}
                    </span>
                  )}
                </i>
              )
            })}
          </div>
          <p className={s.calNote}>An example four weeks.</p>
        </div>

        <div ref={card} className={s.returnCard} aria-hidden="true">
          <StaticBoard fen={proof.boards[0].fen} orientation="black" coords />
          <b className={s.cardRetired}>Retired</b>
        </div>
      </div>
      <p className={shared.srOnly}>An example calendar. A position you train comes back 3 days after it is missed, then a week later, then two weeks later, and is retired after the third right answer.</p>
    </section>
  )
}
