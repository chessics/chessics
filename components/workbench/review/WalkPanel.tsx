'use client'

import { forwardRef, type KeyboardEvent } from 'react'
import type { Stop } from '@/lib/review/recorder/types'
import { STOP_LABEL, walkKey, type WalkAction } from '@/lib/review/walk'
import { LitProse, type LitSquares } from '@/components/board/lit-squares'

export const WALK_TITLE = 'Show me what happened'
export const WALK_KEYS_HINT = 'Arrow keys step through the walk, and Escape leaves it.'
export const REPLY_OFFER = 'Find their reply first'

export interface WalkPanelProps {
  stops: readonly Stop[]
  index: number
  sentence: string | null
  lit: LitSquares
  onAction: (action: WalkAction) => void
  onExercise?: (() => void) | null
}

const WalkPanel = forwardRef<HTMLHeadingElement, WalkPanelProps>(function WalkPanel(
  { stops, index, sentence, lit, onAction, onExercise }, heading,
) {
  const stop = stops[index]
  if (!stop) return null
  const last = index === stops.length - 1
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const action = walkKey(e.key)
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    onAction(action)
  }
  return (
    <section id="review-walk" className="review-walk" data-testid="review-walk" data-role={stop.role}
      aria-labelledby="review-walk-title" aria-describedby="review-walk-keys" onKeyDown={onKeyDown}>
      <p className="review-walk-kicker">{WALK_TITLE}</p>
      <h2 id="review-walk-title" ref={heading} tabIndex={-1} className="review-walk-title focus-landing">
        {STOP_LABEL[stop.role]}
      </h2>
      <ol className="review-walk-stops" aria-hidden="true">
        {stops.map((s, i) => <li key={`${s.role}-${s.ply}`} data-current={i === index || undefined} />)}
      </ol>
      {sentence && <p className="review-walk-sentence" aria-live="polite"><LitProse text={sentence} lit={lit} /></p>}
      <div className="review-walk-actions">
        <button type="button" aria-disabled={index === 0 || undefined}
          onClick={() => { if (index > 0) onAction('back') }}>Back</button>
        <button type="button" onClick={() => onAction(last ? 'leave' : 'next')} data-primary>
          {last ? 'Done' : 'Next'}
        </button>
        {onExercise && <button type="button" onClick={onExercise}>{REPLY_OFFER}</button>}
        <button type="button" onClick={() => onAction('leave')} className="review-walk-leave">Leave the walk</button>
      </div>
      <p id="review-walk-keys" className="sr-only">{WALK_KEYS_HINT}</p>
    </section>
  )
})

export default WalkPanel
