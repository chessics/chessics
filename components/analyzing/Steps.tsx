import type { CSSProperties } from 'react'
import type { StageStatus } from './AnalyzingView'

const STEPS = ['Get your games', 'Check the moves', 'Look for patterns', 'Write your report']
const SAID: Record<StageStatus, string> = { complete: 'done', active: 'in progress', pending: 'not started' }

export default function Steps({ stages, share }: { stages: StageStatus[]; share: number }) {
  return (
    <ol className="wait-steps">
      {STEPS.map((label, i) => (
        <li key={label} data-state={stages[i]}>
          <i aria-hidden="true" style={i === 1 && stages[1] === 'active' ? ({ '--share': share } as CSSProperties) : undefined} />
          {label}
          <span className="sr-only">, {SAID[stages[i]]}</span>
        </li>
      ))}
    </ol>
  )
}
