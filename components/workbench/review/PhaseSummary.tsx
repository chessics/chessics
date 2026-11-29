const PHASES = ['Opening', 'Middlegame', 'Endgame'] as const

export default function PhaseSummary({ opening, middlegame, endgame }: {
  opening: number | null
  middlegame: number | null
  endgame: number | null
}) {
  const values = [opening, middlegame, endgame]
  return (
    <section className="review-phases" aria-labelledby="review-phases-title">
      <h2 id="review-phases-title">Accuracy by phase</h2>
      <dl className="rp-row">
        {PHASES.map((label, i) => (
          <div key={label} className="rp-item">
            <dt>{label}</dt>
            <dd>{values[i] !== null ? `${values[i]!.toFixed(0)}%` : '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
