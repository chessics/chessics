import { Chess } from 'chess.js'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import type { FiveGameReview as Review, UncountedMove } from '@/lib/course/five-game-review'
import { count, numbered, reviewView, why, written } from '@/lib/course/review-view'
import ReviewStudy from './ReviewStudy'

function Uncounted({ hit, game }: { hit: UncountedMove; game: number }) {
  const move = new Chess(hit.fen_before).move(hit.san)
  const side = move.color === 'w' ? 'white' : 'black'
  const [played] = numbered(hit.fen_before, [move.san])
  const line = written(numbered(hit.fen_after, hit.line))
  const end = new Chess(hit.fen_after)
  for (const san of hit.line) end.move(san)
  return (
    <div className="rv-uncounted">
      <h3>
        Game {game}, <b>{played}</b>
      </h3>
      <p>{why(hit, line)}</p>
      <div className="rv-pair">
        <figure>
          <StaticBoard fen={hit.fen_before} orientation={side} coords label={`Before ${played}, from ${side}’s side, with the move drawn`}
            className="[&_[data-arrow]_path]:stroke-current [&_[data-arrow]_polygon]:fill-current"
            arrows={[{ from: move.from, to: move.to, kind: 'played' }]} />
          <figcaption>Before <b>{played}</b></figcaption>
        </figure>
        <figure>
          <StaticBoard fen={end.fen()} orientation={side} coords label={`After the possible line ${line}`} />
          <figcaption>After <b>{line}</b></figcaption>
        </figure>
      </div>
    </div>
  )
}

export default function FiveGameReview({ review, back }: { review: Review; back?: string }) {
  const { totals, slots } = review
  const view = reviewView(review)
  return (
    <section className="course-root ls-root rv-root" aria-labelledby="rv-title">
      <div className="rv-now">
        <header className="rv-head">
          <h1 id="rv-title">{view.answer}</h1>
          <p>{view.under}</p>
        </header>
        <ReviewStudy view={view} back={back} />
      </div>
      <div className="rv-doors">
        <details>
          <summary>What counts</summary>
          <p>A knight, bishop, rook or queen they could take for two pawns’ worth or more after trades, when the engine says the move cost you and you weren’t still winning.</p>
        </details>
        {totals.uncounted > 0 && (
          <details>
            <summary>{count(totals.uncounted, 'move')} not counted</summary>
            {slots.map(({ game, uncounted }, index) => uncounted.map(hit =>
              <Uncounted key={`${game?.id}-${hit.ply}`} game={index + 1} hit={hit} />
            ))}
          </details>
        )}
      </div>
    </section>
  )
}
