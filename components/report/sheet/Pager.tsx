export default function Pager({ at, count, some, onStep }: { at: number; count: number;  some?: boolean; onStep: (to: number) => void }) {
  if (count < 2) return null
  const step = (to: number, label: string, path: string) => (
    <button type="button" className="pager-step" aria-label={label} aria-disabled={to < 0 || to >= count || undefined} onClick={() => to >= 0 && to < count && onStep(to)}>
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d={path} /></svg>
    </button>
  )
  return (
    <div className="pager">
      {step(at - 1, 'Previous board', 'M8 1.5 3.5 6 8 10.5')}
      <span>{at + 1} of {count}{some && ' boards'}</span>
      {step(at + 1, 'Next board', 'M4 1.5 8.5 6 4 10.5')}
    </div>
  )
}
