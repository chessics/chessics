'use client'

import { useState } from 'react'
import { chipOrder, GOAL_LABEL, type Goal } from '@/lib/training/reason'

interface ReasonChipsProps {
  positionId: string
  goal: Goal | null
  disabled: boolean
  onPick: (goal: Goal) => void
}

export default function ReasonChips({ positionId, goal, disabled, onPick }: ReasonChipsProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="training-reason-ask" data-folded={goal !== null && !open ? 'true' : undefined}>
      <p className="training-reason-prompt">
        {goal === null ? 'What should your move do?' : 'Your reason'}
      </p>
      <div className="training-chips" role="group" aria-label="Your reason">
        {chipOrder(positionId).map(g => (
          <button key={g} className="training-chip" aria-pressed={goal === g} disabled={disabled} onClick={() => {
            setOpen(false)
            onPick(g)
          }}>
            {GOAL_LABEL[g]}
          </button>
        ))}
        {goal !== null && (
          <button className="training-btn training-btn-quiet training-chip-change" disabled={disabled} onClick={() => setOpen(true)}>
            Change
          </button>
        )}
      </div>
    </div>
  )
}
