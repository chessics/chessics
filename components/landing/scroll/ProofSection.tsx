'use client'

import { useEffect, useRef } from 'react'
import proof from './data/proof.json'
import wall from './data/wall.json'
import s from './proof.module.css'
import StaticBoard from './StaticBoard'
import { useMedia, useNear, useProgress, useReducedMotion, useReducedFade, tween, UNPINNED_QUERY } from './hooks'
import { range, easeOut, easeInOut } from './progress'
import { blunderLater } from './proofCopy'

type Board = (typeof proof.boards)[number]

const san = (b: Board, k: number) => {
  const ply = (b.moveNo - 1) * 2 + (b.color === 'white' ? 1 : 2) + k
  const n = Math.ceil(ply / 2)
  return `${n}${ply % 2 === 1 ? '.' : '…'}${b.line[k].san}`
}
const wallLine = (line: number[]) => line.map((cp, i) => `${((i / Math.max(1, line.length - 1)) * 100).toFixed(1)},${(20 - Math.tanh(cp / 300) * 16).toFixed(1)}`).join(' ')
const lineOf = (id: string) => wall.find((w) => w.id === id)?.line ?? []
const FLYING = proof.boards.map((b, i) => (b.game !== 'story' ? i : -1)).filter((i) => i >= 0)

export default function ProofSection() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const boards = useRef<Array<HTMLElement | null>>([])
  const flyers = useRef<Array<HTMLDivElement | null>>([])
  const first = useRef<HTMLParagraphElement>(null)
  const title = useRef<HTMLDivElement>(null)
  const near = useNear(section, '1600px')
  const reduced = useReducedMotion()
  const unpinned = useMedia(UNPINNED_QUERY)
  useReducedFade(section, reduced)

  useProgress(section, (p) => {
    const t = p.pinned
    const dim = range(t, 0.72, 0.82)
    const st = stage.current
    const stageRect = st?.getBoundingClientRect()
    const flights = FLYING.map((i) => {
      const li = boards.current[i]
      const tile = document.querySelector<HTMLElement>(`[data-wall-id="${proof.boards[i].game}"]`)
      if (!li || !tile || !stageRect) return null
      const from = tile.getBoundingClientRect()
      const size = (li.firstElementChild as HTMLElement).offsetWidth
      const to = { left: stageRect.left + li.offsetLeft, top: stageRect.top + li.offsetTop, size }
      const k = range(p.enter, 0.1 + FLYING.indexOf(i) * 0.04, 0.68 + FLYING.indexOf(i) * 0.04)
      return { i, tile, from, to, k }
    })
    boards.current.forEach((el, i) => {
      if (!el) return
      const fl = flights.find((f) => f && f.i === i)
      const fly = fl ? (fl.k >= 1 ? 1 : 0) : easeOut(range(p.enter, 0.35, 0.85))
      const blunder = range(t, 0.02 + i * 0.025, 0.08 + i * 0.025)
      const swap = easeOut(range(t, 0.2 + i * 0.055, 0.31 + i * 0.055))
      const draw = range(t, 0.27 + i * 0.055, 0.36 + i * 0.055)
      el.style.setProperty('--in', fly.toFixed(4))
      el.style.setProperty('--bdraw', blunder.toFixed(4))
      el.style.setProperty('--swap', swap.toFixed(4))
      el.style.setProperty('--draw', draw.toFixed(4))
      el.style.setProperty('--dim', dim.toFixed(4))
    })
    flights.forEach((fl, n) => {
      const el = flyers.current[n]
      if (!el) return
      if (!fl || fl.k <= 0 || fl.k >= 1) {
        el.style.visibility = 'hidden'
        if (fl) fl.tile.style.visibility = fl.k > 0 ? 'hidden' : ''
        return
      }
      fl.tile.style.visibility = 'hidden'
      const k = easeInOut(fl.k)
      const half = fl.to.size / 2
      const cx = fl.from.left + fl.from.width / 2 + (fl.to.left + half - fl.from.left - fl.from.width / 2) * k
      const cy = fl.from.top + fl.from.height / 2 + (fl.to.top + half - fl.from.top - fl.from.height / 2) * k - Math.sin(Math.PI * k) * 22
      const x = cx - half
      const y = cy - half
      const sx = (fl.from.width + (fl.to.size - fl.from.width) * k) / fl.to.size
      const sy = (fl.from.height + (fl.to.size - fl.from.height) * k) / fl.to.size
      const turn = easeInOut(range(fl.k, 0.45, 0.95)) * 180
      el.style.visibility = 'visible'
      el.style.width = `${fl.to.size}px`
      el.style.height = `${fl.to.size}px`
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) perspective(1400px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotateY(${turn.toFixed(1)}deg)`
    })
    if (first.current) {
      const o = range(p.enter, 0.8, 0.95) * (1 - range(t, 0.17, 0.22))
      first.current.style.opacity = o.toFixed(3)
      first.current.style.visibility = o < 0.01 ? 'hidden' : 'visible'
    }
    if (title.current) title.current.style.setProperty('--o', range(t, 0.2, 0.25).toFixed(3))
    const copy = document.querySelector<HTMLElement>('[data-games-copy]')
    if (copy) copy.style.opacity = (1 - range(p.enter, 0.05, 0.11)).toFixed(3)
    st?.style.setProperty('--dim', dim.toFixed(4))
  }, near && !reduced && !unpinned)

  useEffect(() => {
    if (!reduced) return
    const copy = document.querySelector<HTMLElement>('[data-games-copy]')
    if (copy) copy.style.opacity = ''
  }, [reduced])

  useEffect(() => {
    if (!unpinned || reduced) return
    const copy = document.querySelector<HTMLElement>('[data-games-copy]')
    if (copy) copy.style.opacity = ''
    flyers.current.forEach((el) => { if (el) el.style.visibility = 'hidden' })
    document.querySelectorAll<HTMLElement>('[data-wall-id]').forEach((el) => { el.style.visibility = '' })
    title.current?.style.setProperty('--o', '1')
    if (first.current) { first.current.style.opacity = '0'; first.current.style.visibility = 'hidden' }
    stage.current?.style.setProperty('--dim', '0')
    const set = (el: HTMLElement, v: Record<string, number>) => Object.entries(v).forEach(([k, x]) => el.style.setProperty(k, x.toFixed(4)))
    const cancels: Array<() => void> = []
    boards.current.forEach((el) => { if (el) set(el, { '--in': 1, '--bdraw': 0, '--swap': 0, '--draw': 0, '--dim': 0 }) })
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue
        io.unobserve(e.target)
        const el = e.target as HTMLElement
        cancels.push(tween(2400, (t) => set(el, {
          '--bdraw': range(t, 0, 0.25),
          '--swap': easeOut(range(t, 0.45, 0.75)),
          '--draw': range(t, 0.72, 0.95),
        })))
      }
    }, { threshold: 0.7 })
    boards.current.forEach((el) => el && io.observe(el))
    return () => { io.disconnect(); cancels.forEach((c) => c()) }
  }, [unpinned, reduced])

  return (
    <section ref={section} className={s.proof} data-section="proof" aria-labelledby="proof-title">
      <div className={s.folderTab} aria-hidden="true"><span>Six games</span></div>
      <div ref={stage} className={s.proofStage}>
        <div ref={title} className={s.proofText}>
          <p ref={first} className={`${s.proofTitle} ${s.proofFirst}`} aria-hidden="true">Six blunders from six games.</p>
          <div className={s.proofMain}>
            <h2 id="proof-title" className={s.proofTitle} data-fade="">Each blunder had a quieter move behind it.</h2>
            <p className={s.proofLine} data-fade="">Stockfish had each game about level before the earlier move and worse right after it. Board 1 is the game above. Boards 2 to 6 are five of the red games on the wall.</p>
          </div>
        </div>
        <ol className={s.proofGrid}>
          {proof.boards.map((b, i) => {
            const T = b.blunderIndex
            const pre = b.line[T - 1]
            const blunder = b.line[T]
            const side = b.color === 'white' ? "White's" : "Black's"
            return (
              <li key={b.game} ref={(el) => { boards.current[i] = el }} className={s.proofBoard} style={{ ['--i' as string]: i }}>
                <div className={s.proofStack}>
                  <div className={s.proofBack} aria-hidden="true">
                    <div className={s.proofBackBoard}>
                      {near && !reduced && <StaticBoard fen={pre.fen} orientation={b.orientation as 'white' | 'black'} arrows={[{ from: blunder.from, to: blunder.to, kind: 'played' }]} coords heavy />}
                    </div>
                  </div>
                  <div className={s.proofFrame}>
                    <StaticBoard
                      fen={b.fen}
                      orientation={b.orientation as 'white' | 'black'}
                      arrows={[{ from: b.move.from, to: b.move.to, kind: 'played' }]}
                      coords
                      heavy
                      label={`Board ${i + 1}, from ${side} side, before ${san(b, 0)}. The move played is a red arrow from ${b.move.from} to ${b.move.to}. The blunder, ${san(b, T)}, came ${T === 2 ? 'on the next move' : `${T / 2} moves later`}.`}
                    />
                  </div>
                </div>
                <p className={s.proofCaption}>
                  <span className={s.proofCapBlunder} aria-hidden="true"><span className={s.proofMove}>{san(b, T)}</span> <span className={s.proofLater}>the blunder</span></span>
                  <span className={s.proofCapRoot}><span className={s.proofMove}>{san(b, 0)}</span> <span className={s.proofLater}>{blunderLater(T)}</span></span>
                </p>
              </li>
            )
          })}
        </ol>
      </div>
      {near && !reduced && !unpinned && (
        <div className={s.flight} aria-hidden="true">
          {FLYING.map((i, n) => {
            const b = proof.boards[i]
            const pre = b.line[b.blunderIndex - 1]
            const line = lineOf(b.game)
            return (
              <div key={b.game} ref={(el) => { flyers.current[n] = el }} className={s.flyer}>
                <div className={s.flyerFront}>
                  <svg viewBox="0 0 100 40" preserveAspectRatio="none">
                    <line x1="0" x2="100" y1="20" y2="20" />
                    {line.length > 1 && <polyline points={wallLine(line)} vectorEffect="non-scaling-stroke" />}
                  </svg>
                </div>
                <div className={s.flyerBack}>
                  <StaticBoard fen={pre.fen} orientation={b.orientation as 'white' | 'black'} coords heavy />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
