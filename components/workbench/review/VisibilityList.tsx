'use client'

import type { VisibilityClaim } from '@/lib/review/visibility'

const p = (x: number) => x.toFixed(3)

export default function VisibilityList({ claims, onShow, inTray = false }: {
  inTray?: boolean
  claims: readonly VisibilityClaim[]
  onShow?: (ply: number) => void
}) {
  if (claims.length === 0) return null
  return (
    <section className="review-visibility" aria-label={inTray ? "Missed moves" : undefined} aria-labelledby={inTray ? undefined : "review-visibility-title"}>
      {!inTray && <h2 id="review-visibility-title" className="border-b border-border pb-[7px] mb-[10px] text-sm font-medium">
        Missed moves at this rating
      </h2>}
      <ul className="space-y-3">
        {claims.map(c => (
          <li key={c.ply} className="text-sm text-text" data-band={c.band}>
            <p className="text-xs text-text-muted">Move {c.moveNumber}, {c.playedSan} played</p>
            <p>{c.sentence}</p>
            {onShow && (
              <button type="button" className={inTray ? "review-incident-link" : "min-h-11 text-gold underline"} onClick={() => onShow(c.ply)}>
                Show move {c.moveNumber}
              </button>
            )}
            <details className="training-receipt">
              <summary>Receipt</summary>
              <dl>
                <dt>Model</dt>
                <dd>{c.receipt.model} (Maia-2, trained on rated Lichess games from ply 10; time pressure not modelled)</dd>
                <dt>Weights sha256</dt>
                <dd className="break-all font-mono">{c.receipt.weightsSha}</dd>
                <dt>Rating band</dt>
                <dd>{c.receipt.eloBand} ({c.receipt.bandRange}), from {c.receipt.eloUsed}, {c.receipt.ratingSource}</dd>
                <dt>Rating conversion</dt>
                <dd>{c.receipt.conversion}</dd>
                <dt>Maia&apos;s probability of {c.bestSan}</dt>
                <dd>{p(c.receipt.pBest)}</dd>
                <dt>Maia&apos;s probability of {c.playedSan}</dt>
                <dd>{p(c.receipt.pPlayed)}</dd>
                <dt>Maia&apos;s top move</dt>
                <dd>{c.receipt.topSan ?? c.receipt.topUci} ({p(c.receipt.pTop)})</dd>
                <dt>Best move from</dt>
                <dd>{c.receipt.engineLabel}, depth {c.receipt.depth}</dd>
                <dt>Bands</dt>
                <dd>{c.receipt.cutPoints}</dd>
                <dt>n</dt>
                <dd>1 position; the cut points come from six accounts, most moves from one player</dd>
              </dl>
            </details>
          </li>
        ))}
      </ul>
    </section>
  )
}
