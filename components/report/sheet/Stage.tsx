'use client'

import Link from 'next/link'
import { forwardRef, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import type { SourceRow } from '@/lib/diagnosis/finding'
import type { PlayedBoard } from '@/lib/report/blunder-report'
import AskBoard, { type Mine } from '@/components/report/guest/AskBoard'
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
  cameFor?: boolean
  onStep: (to: number) => void
  onAgain: () => void
  delay: number
  lost: string | null
  landing: number
  onPhase: (phase: Phase) => void
  better?: StageAsk
  askNow?: number
}

export interface StageAsk {
  ask: string
  send: string
  sendDrawn: string
  onDrawn: (mine: Mine | null) => void
  go: (mine: Mine | null) => void
  offer: ReactNode
}

const Stage = forwardRef<HTMLDivElement, StageProps>(function Stage({ title, board, source, at, count, some, again, reviewLinks, cameFor, onStep, onAgain, delay, lost, landing, onPhase, better, askNow = 0 }, wood) {
  const id = `${board?.key}:${again}`
  const [started, setStarted] = useState(false)
  const [show, setShow] = useState<{ id: string; phase: Phase }>({ id, phase: 'before' })
  const [asked, setAsked] = useState<string | null>(null)
  const asking = !!better && asked === id
  const [askedNow, setAskedNow] = useState(askNow)
  if (askedNow !== askNow) {
    setAskedNow(askNow)
    setAsked(id)
  }
  const [drawn, setDrawn] = useState<{ id: string; mine: Mine } | null>(null)
  const last = asking && drawn?.id === id ? drawn.mine : null
  const same = !!last && last.san === board?.san
  const mine = same ? null : last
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
  const press = better ? () => setAsked(id) : onAgain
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
        {...(!asking && {
          role: 'button',
          tabIndex: 0,
          'aria-label': `The board after ${board.san}. ${better ? better.ask : 'Play it again'}`,
          onClick: press,
          onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press() } },
        })}
      >
        <Position key={id} board={board} phase={asking ? 'before' : phase} lost={lost} />
        {asking && <AskBoard board={board} mine={mine} onMine={(m) => { setDrawn({ id, mine: m }); better.onDrawn(m.san === board.san ? null : m) }} />}
      </div>
      {asking
        ? <p className="stage-words" aria-live="polite">{same ? <>You played <b>{board.san}</b> in the game. Drag a different move.</> : !mine ? <>Drag the move you would play instead of <b>{board.san}</b>.</> : <>You chose {mine.san} instead of <b>{board.san}</b>.</>}</p>
        : <Words board={board} phase={phase} className="stage-words" />}
      <p className="stage-game">
        <span>Move {source.moveNumber}{source.opponent && ` against ${source.opponent}`}</span>
        {reviewLinks && !cameFor && <Link href={`/games/${source.gameId}/review?chain=${source.rootPly}`} prefetch={false} className="sheet-link">Review this game</Link>}
        {better && !asking && <button type="button" className="sheet-link" onClick={onAgain}>Play it again</button>}
      </p>
      {reviewLinks && cameFor && (
        <Link href={`/games/${source.gameId}/review?chain=${source.rootPly}&show=better`} prefetch={false} className="stage-answer">Show the better move</Link>
      )}
      {better && (
        <div className="stage-better" data-asking={asking ? '' : undefined} data-drawn={mine ? '' : undefined}>
          {asking ? (
            <>
              <button type="button" className="editorial-action" onClick={() => better.go(mine)}>{mine ? better.sendDrawn : better.send}</button>
              <button type="button" className="sheet-link" onClick={() => { setAsked(null); setDrawn(null); better.onDrawn(null) }}>Back to {board.san}</button>
            </>
          ) : (
            <>
              <button type="button" className="stage-ask" onClick={press}>{better.ask}</button>
              {better.offer}
            </>
          )}
        </div>
      )}
    </div>
  )
})
export default Stage
