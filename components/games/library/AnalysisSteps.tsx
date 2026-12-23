import { elapsedLabel, rowJobStep, type RowJob } from '@/lib/games/analyze-job'

export type RunningJob = Extract<RowJob, { phase: 'starting' | 'analyzing' }>
type EndedJob = Extract<RowJob, { phase: 'done' }>

export function analysisStep(percent: number): 0 | 1 | 2 {
  return percent < 5 ? 0 : percent < 80 ? 1 : 2
}

export default function AnalysisSteps({ job, progress, elapsedMs, leave = true }: {
  job: RunningJob | EndedJob
  progress: number | null
  elapsedMs: number
  leave?: boolean
}) {
  const ended = job.phase === 'done'
  const step = ended ? { label: 'Your review is ready', percent: 100 } : rowJobStep(job.phase, progress)
  const at = ended ? 3 : analysisStep(step.percent)
  return (
    <div className="lib-steps" data-ended={ended ? '' : undefined}>
      <div className="lib-steps-track" aria-hidden="true">
        {[0, 1, 2].map((i) => <i key={i} data-state={i < at ? 'done' : i === at ? 'now' : undefined} />)}
      </div>
      <p className="lib-steps-text">
        {step.label} <span className="lib-steps-time">{elapsedLabel(elapsedMs)}</span>
      </p>
      {leave && !ended && <p className="lib-steps-leave">It keeps going if you leave this page.</p>}
    </div>
  )
}
