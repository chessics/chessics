'use client'

import { createElement, useEffect, useRef, type CSSProperties } from 'react'
import StaticBoard, { type StaticArrow } from '@/components/landing/scroll/StaticBoard'
import { boardText } from '@/lib/board/board-text'
import { lifted } from '@/lib/course/landing-flow'
import { cellOf } from './BoardMotion'
import { PIECES } from './Capture'
import './lesson-squares.css'

export interface LessonSquare {
  fen: string
  orientation: 'white' | 'black'
  label: string
  played: { from: string; to: string }
  held: { from: string; to: string; san: string } | null
  takers: readonly string[]
}

export const shade = (lit: readonly string[], side: 'white' | 'black') =>
  `M0 0H8V8H0Z${lit.map(sq => `M${cellOf(sq, side).join(' ')}v1h1v-1Z`).join('')}`

function usePlayOnSight() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const figures = Array.from(root.current?.querySelectorAll<HTMLElement>('figure') ?? [])
    const play = (els: Element[]) =>
      els.forEach((el, i) => {
        ;(el as HTMLElement).style.setProperty('--turn', String(i))
        el.classList.add('is-seen')
      })
    if (typeof IntersectionObserver === 'undefined') return play(figures)
    const io = new IntersectionObserver(
      entries => {
        const seen = entries.filter(e => e.isIntersecting).map(e => e.target)
        play(seen)
        seen.forEach(el => io.unobserve(el))
      },
      { threshold: 0.6 }
    )
    figures.forEach(f => io.observe(f))
    return () => io.disconnect()
  }, [])
  return root
}

const length = ({ from, to }: { from: string; to: string }) =>
  Math.hypot(from.charCodeAt(0) - to.charCodeAt(0), from.charCodeAt(1) - to.charCodeAt(1))

export function LessonSquares({ squares }: { squares: LessonSquare[] }) {
  const root = usePlayOnSight()
  if (!squares.length) return null

  return (
    <div ref={root} className="lesson-squares" style={{ '--across': squares.length === 4 ? 2 : Math.min(3, squares.length) } as CSSProperties}>
      {squares.map(({ fen, orientation, label, played, held, takers }, i) => {
        const arrows: StaticArrow[] = [{ ...played, kind: 'played' }]
        if (held) arrows[length(held) > length(played) ? 'unshift' : 'push']({ from: held.from, to: held.to, kind: 'held' })
        const hand = lifted(fen, played.from)
        const [x, y] = cellOf(played.from, orientation)
        const [tx, ty] = cellOf(played.to, orientation)
        return (
          <figure key={i}>
            <div className="lesson-board">
              <StaticBoard fen={hand?.fen ?? fen} orientation={orientation} arrows={arrows}
                label={`Before ${label}, from ${orientation}’s side. ${boardText(fen)}`} />
              <svg className="lesson-shade" viewBox="0 0 8 8" aria-hidden="true"><path fillRule="evenodd" d={shade([played.to, ...takers], orientation)} /></svg>
              {hand && (
                <div className="lesson-hand cg-wrap" aria-hidden="true" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%`, '--dx': `${(tx - x) * 100}%`, '--dy': `${(ty - y) * 100}%` } as CSSProperties}>
                  {createElement('piece', { className: `${PIECES[hand.piece]} ${hand.color}` })}
                </div>
              )}
            </div>
            <figcaption>
              <span className="lesson-played">{label}</span>
              {held && <span className="lesson-held">Your try <span>{held.san}</span></span>}
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
