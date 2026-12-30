'use client'

import Link from 'next/link'
import { forwardRef, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import type { SourceRow } from '@/lib/diagnosis/finding'
import type { PlayedBoard } from '@/lib/report/blunder-report'
import Pager from './Pager'
import Position, { type Phase } from './Position'
import Words from './Words'

const HOLD: Record<Exclude<Phase, 'rest'>, number> = { before: 300, arrow: 380, yours: 640 }
const QUICK: typeof HOLD = { before: 260, arrow: 360, yours: 520 }

const LANDED = 160

interface StageProps {
  title: string
  board: PlayedBoard | null
  source: SourceRow | null
  at: number
  count: number
  some?: boolean
  again: number
  reviewLinks: boolean
  onStep: (to: number) => void
  onAgain: () => void
  delay: number
  lost: string | null
  landing: number
  onPhase: (phase: Phase) => void
}

const Stage = forwardRef<HTMLDivElement, StageProps>(function Stage({ title, board, source, at, count, some, again, reviewLinks, onStep, onAgain, delay, lost, landing, onPhase }, wood) {
  const id = `${board?.key}:${again}`
  const [started, setStarted] = useState(false)
  const [show, setShow] = useState<{ id: string; phase: Phase }>({ id, phase: 'before' })
  let phase = show.phase
  if (show.id !== id) {
    phase = prefersReducedMotion() ? 'rest' : 'before'
    setShow({ id, phase })
    if (!started) setStarted(true)
  }
  const tell = useRef(onPhase)
  useEffect(() => { tell.current = onPhase })
  useEffect(() => { tell.current(phase) }, [phase])

  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (prefersReducedMotion()) return setShow((s) => ({ ...s, phase: 'rest' }))
    let watch: IntersectionObserver | null = null
    const t = setTimeout(() => {
      const el = top.current?.querySelector('.stage-wood')
      if (!el || typeof IntersectionObserver === 'undefined') return setStarted(true)
      watch = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { watch?.disconnect(); setStarted(true) } }, { threshold: 0.85 })
      watch.observe(el)
    }, delay)
    return () => { clearTimeout(t); watch?.disconnect() }
  }, [delay])

  useEffect(() => {
    if (!started || phase === 'rest') return
    const pace = at > 0 ? QUICK : HOLD
    const t = setTimeout(() => {
      setShow({ id, phase: phase === 'before' ? 'arrow' : phase === 'arrow' ? 'yours' : 'rest' })
    }, phase === 'before' && landing > 0 ? landing + LANDED : pace[phase])
    return () => clearTimeout(t)
  }, [started, phase, id, at, landing])

  if (!board || !source) return null
  return (
    <div ref={top} className="stage">
      <div className="stage-top">
        <p id="stage-title" tabIndex={-1} className="stage-title">{title}</p>
        <Pager at={at} count={count} some={some} onStep={onStep} />
      </div>
      <p className="sr-only" aria-live="polite">{title}, {at + 1} of {count}. {board.caption ?? board.label}</p>
      <div
        ref={wood}
        className="stage-wood"
        role="button"
        tabIndex={0}
        aria-label={`The board after ${board.san}. Play it again`}
        onClick={onAgain}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAgain() } }}
      >
        <Position key={id} board={board} phase={phase} lost={lost} />
      </div>
      <Words board={board} phase={phase} className="stage-words" />
      <p className="stage-game">
        <span>Move {source.moveNumber}{source.opponent && ` against ${source.opponent}`}</span>
        {reviewLinks && <Link href={`/games/${source.gameId}/review?chain=${source.rootPly}`} prefetch={false} className="sheet-link">Review this game</Link>}
      </p>
    </div>
  )
})
export default Stage
