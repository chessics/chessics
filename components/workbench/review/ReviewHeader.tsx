export interface ReviewHeaderProps {
  opponent: string
  resultLabel: string
  result: 'win' | 'loss' | 'draw'
  date: string
  timeControl: string | null
  colour: string
  opening: string | null
  userRating: number | null
  opponentRating: number | null
  accuracy: number | null
}

export default function ReviewHeader({
  opponent, resultLabel, result, date, timeControl, colour, opening, userRating, opponentRating, accuracy,
}: ReviewHeaderProps) {
  const when: Array<{ key: string; node: React.ReactNode }> = [{ key: 'date', node: date }]
  if (timeControl) when.push({ key: 'clock', node: timeControl })
  if (colour) when.push({ key: 'colour', node: colour })
  const ratings: Array<{ key: string; node: React.ReactNode }> = []
  if (userRating) ratings.push({ key: 'you', node: <>You <b>{userRating}</b></> })
  if (opponentRating) ratings.push({ key: 'opp', node: <>Opp <b>{opponentRating}</b></> })
  const accuracyFact: Array<{ key: string; node: React.ReactNode }> =
    accuracy !== null ? [{ key: 'accuracy', node: (
      <details className="rh-door">
        <summary><b>{accuracy.toFixed(0)}%</b> accuracy</summary>
        <span>How close your moves were to the engine’s best ones, over the whole game.</span>
      </details>
    ) }] : []
  const cluster = (items: typeof when, name: string) => items.length > 0 && (
    <span className="rh-group" data-group={name}>
      {items.map((fact, i) => (
        <span key={fact.key} className="rh-fact">
          {i > 0 && <span className="rh-dot" aria-hidden="true">·</span>}
          <span>{fact.node}</span>
        </span>
      ))}
    </span>
  )

  return (
    <div className="review-header" data-header="redesign">
      <div className="rh-who">
        <h1>vs {opponent}</h1>
        <span className="rh-result" data-result={result}>{resultLabel}</span>
      </div>
      {opening && <p className="rh-opening">{opening}</p>}
      <div className="rh-facts">
        {cluster(when, 'when')}
        {cluster(ratings, 'ratings')}
        {cluster(accuracyFact, 'accuracy')}
      </div>
    </div>
  )
}
