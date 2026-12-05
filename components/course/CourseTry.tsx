'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { X } from 'lucide-react'
import TrainingBoard, { type DrawnArrow } from '@/components/training/TrainingBoard'
import { takeFocusIfLost } from '@/components/training/focus'
import { arrowUci } from '@/lib/training/keyboard-board'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import { failureMessage } from '@/lib/ratelimit-message'
import { squaresNamed, withLitSquares } from '@/lib/board/squares'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import type { CourseAnswer } from '@/lib/course/answer'
import type { TryPosition } from '@/lib/course/steps'
import { Board } from './shared'
import '@/components/training/training.css'

type Phase = { name: 'board' } | { name: 'committing' } | { name: 'reveal'; answer: CourseAnswer } | { name: 'error'; message: string }

const NOT_LOADED = "The answer didn't load. Try again."

function sanOf(fen: string, a: { from: string; to: string; promotion?: string }): string {
  try {
    return new Chess(fen).move({ from: a.from, to: a.to, promotion: a.promotion ?? 'q' })?.san ?? `${a.from}${a.to}`
  } catch {
    return `${a.from}${a.to}`
  }
}

function useWidth(ref: React.RefObject<HTMLDivElement>): number {
  const [w, setW] = useState(360)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setW(Math.max(240, Math.min(480, Math.floor(el.clientWidth))))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

export interface TryReveal {
  answer: CourseAnswer
}

export default function CourseTry({
  position,
  checkUrl,
  onReveal,
  children,
}: {
  position: TryPosition
  checkUrl: string
  onReveal?: (answer: CourseAnswer) => void
  children?: (state: { answering: boolean; answer: CourseAnswer | null; controls: React.ReactNode }) => React.ReactNode
}) {
  const [phase, setPhase] = useState<Phase>({ name: 'board' })
  const [arrows, setArrows] = useState<DrawnArrow[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const prevArrowsLen = useRef(0)
  const size = useWidth(wrap)

  useEffect(() => {
    if (arrows.length < prevArrowsLen.current) {
      takeFocusIfLost(wrap.current?.querySelector<HTMLElement>('[data-keyboard-board]') ?? null, document.activeElement, document)
    }
    prevArrowsLen.current = arrows.length
  }, [arrows.length])

  const commit = useCallback(
    async (chosen: string | null) => {
      if (phase.name !== 'board') return
      setPhase({ name: 'committing' })
      try {
        const res = await fetch(checkUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ ref: position.ref, move: chosen }),
        })
        if (!res.ok) return setPhase({ name: 'error', message: failureMessage(res.status, NOT_LOADED) })
        const answer = (await res.json()) as CourseAnswer
        setPhase({ name: 'reveal', answer })
        onReveal?.(answer)
      } catch {
        setPhase({ name: 'error', message: NOT_LOADED })
      }
    },
    [phase.name, checkUrl, position.ref, onReveal]
  )

  useEffect(() => {
    if (phase.name !== 'board') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || keyBelongsToControl(e.target)) return
      if (selected !== null && arrows[selected]) {
        e.preventDefault()
        commit(arrowUci(arrows[selected]))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase.name, selected, arrows, commit])

  const onDraw = (a: DrawnArrow) => {
    const existing = arrows.findIndex(p => p.from === a.from && p.to === a.to)
    if (existing >= 0) return setSelected(existing)
    setArrows([...arrows, a])
    setSelected(arrows.length)
  }
  const removeArrow = (i: number) => {
    setArrows(prev => prev.filter((_, j) => j !== i))
    setSelected(sel => (sel === null || sel === i ? null : sel > i ? sel - 1 : sel))
  }

  const answering = phase.name === 'board' || phase.name === 'committing'
  const answer = phase.name === 'reveal' ? phase.answer : null
  const side = position.color === 'white' ? 'White' : 'Black'

  const controls = answering ? (
    <>
      {arrows.length === 0 ? (
        <p className="course-hint">Drag a piece to draw your move. It snaps back, so you can try a few. Pick one, then press Commit.</p>
      ) : (
        <ul className="course-candidates" aria-label="Candidate moves">
          {arrows.map((a, i) => (
            <li key={`${a.from}${a.to}`} className={i === selected ? 'is-chosen' : undefined}>
              <button className="course-btn" onClick={() => setSelected(i)} aria-pressed={i === selected}>
                {sanOf(position.fen, a)}
              </button>
              <button className="course-btn course-btn-quiet" style={{ padding: '0 8px' }} onClick={() => removeArrow(i)} aria-label={`Remove ${sanOf(position.fen, a)}`}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="course-actions" style={{ marginTop: 14 }}>
        <button
          className="course-btn course-btn-primary"
          disabled={selected === null || phase.name === 'committing'}
          onClick={() => selected !== null && commit(arrowUci(arrows[selected]))}
        >
          {phase.name === 'committing' ? 'Committing' : 'Commit'}
        </button>
        <button className="course-btn" disabled={phase.name === 'committing'} onClick={() => commit(null)}>
          Just show me
        </button>
      </div>
    </>
  ) : phase.name === 'error' ? (
    <div className="course-actions" style={{ marginTop: 14 }}>
      <p className="course-say" role="alert">
        {phase.message}
      </p>
      <button className="course-btn course-btn-primary" onClick={() => setPhase({ name: 'board' })}>
        Try again
      </button>
    </div>
  ) : null

  let shapes: BoardShape[] = []
  if (answer) {
    shapes = [{ orig: answer.game.from, dest: answer.game.to, brush: 'mistake' }]
    if (answer.yours && !(answer.yours.from === answer.game.from && answer.yours.to === answer.game.to)) {
      shapes.push({ orig: answer.yours.from, dest: answer.yours.to, brush: 'unchecked' })
    }
    shapes = withLitSquares(shapes, squaresNamed(`${answer.yours?.sentence ?? ''} ${answer.game.sentence}`))
  }

  return (
    <div className="course-table">
      <div ref={wrap} className="course-stage">
        <p className="course-sr" aria-live="polite">
          {answering ? message ?? `${side} to play.` : answer ? `${answer.yours?.sentence ?? ''} ${answer.game.sentence}` : ''}
        </p>
        {answering ? (
          <TrainingBoard
            fen={position.fen}
            previousMove={position.lastMove ?? undefined}
            orientation={position.color}
            movingSide={position.color}
            arrows={arrows}
            selected={selected}
            onDraw={onDraw}
            onSelectArrow={setSelected}
            size={size}
            onAnnounce={setMessage}
          />
        ) : (
          <Board
            fen={position.fen}
            color={position.color}
            lift
            lastMove={position.lastMove}
            shapes={shapes}
            label={`Position before ${position.moveNumber}, from ${position.color}'s side.${answer ? ' Red: your game move.' : ''}${answer?.yours ? ' White arrow: the move you drew.' : ''}`}
          />
        )}
      </div>
      <section className="course-panel" aria-live="off">
        {children?.({ answering, answer, controls })}
      </section>
    </div>
  )
}
