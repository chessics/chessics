'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ChessBoard from '@/components/workbench/ChessBoard'
import type { CounterfactualReveal } from '@/lib/training/counterfactual'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import { useFocusWhenLost } from './focus'

interface Props {
  cf: CounterfactualReveal
  orientation: 'white' | 'black'
  size: number
  onDone: () => void
}

function frames(fen: string, ucis: string[]): { fen: string; last: [string, string] | null }[] {
  const c = new Chess(fen)
  const out: { fen: string; last: [string, string] | null }[] = [{ fen, last: null }]
  for (const u of ucis) {
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    out.push({ fen: c.fen(), last: [u.slice(0, 2), u.slice(2, 4)] })
  }
  return out
}

const BAND_WORDS = { better: 'better for your side', level: 'about level', worse: 'worse for your side' } as const

export default function CounterfactualReplay({ cf, orientation, size, onDone }: Props) {
  const all = useMemo(() => frames(cf.fen, cf.line_uci), [cf.fen, cf.line_uci])
  const [at, setAt] = useState(1)
  const headingRef = useFocusWhenLost<HTMLParagraphElement>(cf.receipt.seed)
  const frame = all[at]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keyBelongsToControl(e.target)) return
      if (e.key === 'ArrowRight') setAt(a => Math.min(all.length - 1, a + 1))
      else if (e.key === 'ArrowLeft') setAt(a => Math.max(0, a - 1))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [all.length])

  const moveNo = (i: number) => {
    const fullmove = Number(cf.fen.split(' ')[5])
    const whiteFirst = cf.fen.split(' ')[1] === 'w'
    const ply = i + (whiteFirst ? 0 : 1)
    return { no: fullmove + Math.floor(ply / 2), white: ply % 2 === 0 }
  }
  const r = cf.receipt
  const held = cf.behind.held
  const played = cf.behind.played

  return (
    <div className="training-grid" data-testid="counterfactual">
      <ChessBoard fen={frame.fen} orientation={orientation} lastMove={frame.last} size={size} sounds />
      <div className="training-panel">
        <p ref={headingRef} tabIndex={-1} className="training-verdict focus-landing">Played on from {held.san}</p>
        <p className="training-sentence">{cf.sentence}</p>
        <p className="training-hint">{cf.line_note}</p>

        <ol className="replay-moves" aria-label="The line on the board">
          {cf.line_san.map((san, i) => {
            const m = moveNo(i)
            return (
              <li key={i} className={i + 1 === at ? 'is-current' : undefined} aria-current={i + 1 === at ? 'step' : undefined}>
                <span className="replay-san">
                  {m.white ? `${m.no}.` : `${m.no}...`} {san}
                </span>
                <span className={`replay-who is-${m.white === (orientation === 'white') ? 'you' : 'opponent'}`}>
                  {m.white === (orientation === 'white') ? 'your side' : 'their side'}
                </span>
              </li>
            )
          })}
        </ol>

        <div className="replay-controls">
          <button className="replay-icon" onClick={() => setAt(a => Math.max(0, a - 1))} disabled={at === 0} aria-label="Previous move">
            <ChevronLeft size={18} />
          </button>
          <button className="replay-icon" onClick={() => setAt(a => Math.min(all.length - 1, a + 1))} disabled={at === all.length - 1} aria-label="Next move">
            <ChevronRight size={18} />
          </button>
          <span className="replay-keys">← → to step</span>
        </div>

        <div className="training-actions">
          <button className="training-btn training-btn-primary" onClick={onDone}>
            Back to the answer
          </button>
        </div>

        <details className="training-receipt">
          <summary>How these play-outs were made</summary>
          <p className="training-sentence">{played.sentence}</p>
          <dl>
            {([held, played] as const).map((b, i) => (
              <Fragment key={i}>
                <dt>{i === 0 ? `After ${b.san}, the move that held` : `After ${b.san}, your game move`}</dt>
                <dd>
                  {(['better', 'level', 'worse'] as const).map(o => `${b.counts[o]} ${BAND_WORDS[o]}`).join(', ')} of {r.n}; middle outcome{' '}
                  {b.median_cp > 0 ? '+' : ''}
                  {b.median_cp} cp, your side ({b.median_standing}); ended by{' '}
                  {Object.entries(b.ends).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ')}
                </dd>
              </Fragment>
            ))}
            <dt>Who played</dt>
            <dd>
              {r.model} for both sides, sampled at temperature {r.temperature}, up to {r.horizon} plies or the end of the game
            </dd>
            <dt>Weights</dt>
            <dd>sha256 {r.weights_sha}</dd>
            <dt>Ratings</dt>
            <dd>
              White {r.rating_white}, Black {r.rating_black} ({r.rating_source}); fed to Maia as {r.maia_white} and {r.maia_black} (bands{' '}
              {r.band_white ?? 'unknown'} and {r.band_black ?? 'unknown'}); conversion: {r.conversion}
            </dd>
            <dt>Play-outs</dt>
            <dd>
              {r.n} after each move, paired: play-out k after both moves uses the same random seed; base seed {r.seed}; line shown is play-out {r.representative_index}
            </dd>
            <dt>End positions scored by</dt>
            <dd>{r.end_engine}; a finished game by the rules; bands at +50 and -50 cp</dd>
          </dl>
        </details>
      </div>
    </div>
  )
}
