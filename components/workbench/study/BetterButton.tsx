import { Lightbulb, Undo2 } from 'lucide-react'

export type BetterState = 'ready' | 'asking' | 'shown' | 'none' | 'failed'
export interface Better {
  state: BetterState
  sentence: string | null
  press: () => void
  lead?: boolean
}

export default function BetterButton({ better, san, ask }: { better: Better; san: string; ask: string }) {
  const { state, press, lead } = better
  const idle = state === 'asking' || state === 'none'
  return (
    <button type="button" data-testid="better-move" data-state={state} data-lead={(lead && state !== 'shown') || undefined} aria-pressed={state === 'shown'} aria-busy={state === 'asking' || undefined}
      aria-disabled={idle || undefined} onClick={() => { if (!idle) press() }}>
      {state === 'shown' ? <Undo2 size={16} aria-hidden /> : <Lightbulb size={16} aria-hidden />}
      <span aria-live="polite">{state === 'shown' ? `Back to ${san}` : state === 'asking' ? 'Looking for it' : state === 'none' ? 'No clearly better move'
        : state === 'failed' ? 'Couldn’t check. Try again' : ask}</span>
    </button>
  )
}
