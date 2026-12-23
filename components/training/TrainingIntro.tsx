'use client'

import { useEffect, useRef, useState } from 'react'
import IntroBoard from './IntroBoard'
import { introBoardSize, useMeasure } from './useBoardSize'

export const INTRO_STEPS = [
  'Positions from your own games, just before the slide.',
  'Drag a piece to draw your move. Try a few, then commit.',
  'See the best move, and what happened in your game.',
  'A miss comes back in 3 days. Three right in a row and it’s learned.',
] as const

export function IntroSteps({ current = null }: { current?: number | null }) {
  return (
    <ol className="training-intro-steps" data-playing={current === null ? undefined : 'true'}>
      {INTRO_STEPS.map((step, i) => (
        <li key={i} className={i === current ? 'is-current' : undefined}>
          <span className="training-intro-num" aria-hidden>
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

export default function TrainingIntro({ onStart, size = 400 }: { onStart: () => void; size?: number }) {
  const [board, setBoard] = useState(size)
  useMeasure(() => setBoard(introBoardSize(size, window.innerWidth, window.innerHeight)), [size])
  const [step, setStep] = useState<number | null>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    startRef.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="training-grid training-intro-grid">
      <IntroBoard size={board} onStep={setStep} />
      <div className="training-panel">
        <h1 className="training-title">How training works</h1>
        <IntroSteps current={step} />
        <div className="training-actions">
          <button ref={startRef} className="training-btn training-btn-primary" onClick={onStart}>
            Start training
          </button>
          <p className="training-hint">There’s no clock.</p>
        </div>
      </div>
    </div>
  )
}
