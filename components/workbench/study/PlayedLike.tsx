import type { PlayedLike as Played } from '@/lib/review/played-like'
import { estimateFigure, estimateNote, estimateRange, estimateRuler, estimateSentence, isEstimate } from '@/lib/review/played-like-view'

export default function PlayedLike({ you, opponent, rating }: { you: Played | null; opponent: Played | null; rating: number | null }) {
  if (!isEstimate(you)) return you?.none === 'short' ? (
    <section>
      <h2>Played like</h2>
      <p className="stats-note">This game is too short to estimate a rating.</p>
    </section>
  ) : null
  const ruler = estimateRuler(you, rating)
  const [low, high] = ruler.band
  return (
    <section>
      <h2>Played like</h2>
      <p className="stats-note">{estimateNote(you)}</p>
      <dl className="stats-row">
        <div data-lead><dt>You</dt><dd>{estimateFigure(you)}</dd></div>
        <div><dt>Could be</dt><dd>{estimateRange(you)}</dd></div>
        {isEstimate(opponent) && <div><dt>Opponent</dt><dd>{estimateFigure(opponent)}</dd></div>}
      </dl>
      <div className="played" role="img" aria-label={estimateSentence(you, rating)}>
        {ruler.rating !== null && <p style={{ left: `${ruler.rating}%`, transform: `translateX(-${ruler.rating}%)` }}>Your rating {rating}</p>}
        <div>
          <i className="played-band" style={{ left: `${low}%`, width: `${high - low}%`, transformOrigin: `${(ruler.mark - low) / (high - low) * 100}%` }} />
          <svg viewBox={`${ruler.from} 0 ${ruler.to - ruler.from} 1`} preserveAspectRatio="none">
            <path d={`M${ruler.from} 1 H${ruler.to} ${ruler.hundreds.map(v => `M${v} 1 V${v % 500 ? .8 : .6}`).join(' ')}`} />
          </svg>
          {ruler.rating !== null && <i className="played-rating" style={{ left: `${ruler.rating}%` }} />}
          <i className="played-mark" style={{ left: `${ruler.mark}%` }} />
        </div>
        {ruler.labels.map(([value, at]) => <span key={value} style={{ left: `${at}%` }} data-edge={at < 4 ? 'left' : at > 96 ? 'right' : undefined}>{value}</span>)}
        <strong style={{ left: `${ruler.mark}%` }}>{estimateFigure(you)}</strong>
      </div>
    </section>
  )
}
