'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import games from './data/games.json'
import s from './story.module.css'
import gm from './games.module.css'
import { useReducedMotion } from './hooks'
import { watchProgress } from './progress'
import { subscribeRibbon } from './ribbonStore'
import { END_PLY, ROOT_PLY } from './boardTimeline'

const ev = games[0].evals
const MAX_PLIES = Math.max(...games.map((g) => g.evals.length))
const LAST = ev.length - 1
const X = (ply: number) => (ply / (MAX_PLIES - 1)) * 1000
const Y = (cp: number) => 50 - Math.tanh(cp / 300) * 42.5
const line = ev.map((cp, i) => `${i ? 'L' : 'M'} ${X(i).toFixed(2)} ${Y(cp).toFixed(2)}`).join(' ')
const area = `${line} L ${X(LAST).toFixed(2)} 50 L 0 50 Z`
const SX_BAND = (MAX_PLIES - 1) / END_PLY

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export default function Chapter({ children }: { children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const g = useRef<SVGGElement>(null)
  const reveal = useRef<SVGRectElement>(null)
  const marker = useRef<SVGLineElement>(null)
  const turn = useRef<SVGLineElement>(null)
  const ticker = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const root = wrap.current
    if (reduced || !root) return
    const home = root.querySelector<HTMLElement>('[data-ribbon-home]')
    const games = root.querySelector<HTMLElement>('[data-section="games"]')
    const row = root.querySelector<HTMLElement>('[data-row-first] svg')
    if (!home || !games || !row || !box.current) return
    let ply = 0
    let m = 0
    let lastLabel = ''

    const draw = () => {
      const el = box.current!
      const h = home.getBoundingClientRect()
      const lift = Math.max(0, window.innerHeight - games.getBoundingClientRect().top)
      const homeRect = new DOMRect(h.left, h.top + lift, h.width, h.height)
      const r = row.getBoundingClientRect()
      const k = ease(m)
      const left = lerp(homeRect.left, r.left, k)
      const top = lerp(homeRect.top, r.top, k)
      const width = lerp(homeRect.width, r.width, k)
      const height = lerp(homeRect.height, r.height, k)
      el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`
      el.style.width = `${width.toFixed(1)}px`
      el.style.height = `${height.toFixed(1)}px`
      el.style.setProperty('--m', k.toFixed(4))
      const sx = Math.exp(lerp(Math.log(SX_BAND), 0, k))
      g.current?.setAttribute('transform', `scale(${sx.toFixed(5)} 1)`)
      const shown = lerp(ply, LAST, k)
      reveal.current?.setAttribute('width', X(shown).toFixed(2))
      marker.current?.setAttribute('transform', `translate(${(X(ply) * sx).toFixed(2)} 0)`)
      root.style.setProperty('--handoff', m >= 0.999 ? '1' : '0')
      el.dataset.placed = ''
    }

    const fromGeometry = () => {
      const vh = window.innerHeight
      m = clamp01((vh - games.getBoundingClientRect().top) / vh)
      box.current?.style.setProperty('--out', clamp01(m * 5).toFixed(3))
    }
    const unsubStore = subscribeRibbon((st) => {
      ply = st.ply
      if (turn.current) turn.current.style.opacity = String(st.turn)
      if (ticker.current && st.label !== lastLabel) { ticker.current.textContent = st.label; lastLabel = st.label }
    })
    const unsubGames = watchProgress(root, () => { fromGeometry(); draw() })
    const onResize = () => { fromGeometry(); draw() }
    window.addEventListener('resize', onResize)
    return () => { unsubStore(); unsubGames(); window.removeEventListener('resize', onResize) }
  }, [reduced])

  return (
    <div ref={wrap} className={`${s.chapter} ${gm.chapter}`}>
      {!reduced && (
        <div className={s.ribbonLayer} aria-hidden="true">
          <div ref={box} className={s.ribbonBox}>
            <span className={s.ticker} ref={ticker}>Start</span>
            <span className={s.ribbonAhead}>Black better</span>
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className={s.ribbonSvg}>
              <defs>
                <clipPath id="ribbon-reveal"><rect ref={reveal} x="0" y="0" width="0" height="100" /></clipPath>
                <clipPath id="ribbon-up"><rect x="0" y="0" width="1000" height="50" /></clipPath>
                <clipPath id="ribbon-down"><rect x="0" y="50" width="1000" height="50" /></clipPath>
                <clipPath id="ribbon-box"><rect x="0" y="-10" width="1000" height="120" /></clipPath>
              </defs>
              <g clipPath="url(#ribbon-box)">
                <g ref={g}>
                  <line x1="0" x2={X(LAST)} y1="50" y2="50" className={s.ribbonZero} vectorEffect="non-scaling-stroke" />
                  <g clipPath="url(#ribbon-reveal)">
                    <path d={area} clipPath="url(#ribbon-up)" className={s.ribbonUp} />
                    <path d={area} clipPath="url(#ribbon-down)" className={s.ribbonDown} />
                    <path d={line} className={s.ribbonLine} vectorEffect="non-scaling-stroke" />
                  </g>
                  <line ref={turn} x1={X(ROOT_PLY + 1)} x2={X(ROOT_PLY + 1)} y1="4" y2="96" className={s.turnRed} vectorEffect="non-scaling-stroke" style={{ opacity: 0 }} />
                </g>
                <line ref={marker} x1="0" x2="0" y1="0" y2="100" className={s.ribbonMarker} vectorEffect="non-scaling-stroke" />
              </g>
            </svg>
            <span className={s.ribbonBehind}>White better</span>
          </div>
        </div>
      )}
      {children}
    </div>
  )
}
