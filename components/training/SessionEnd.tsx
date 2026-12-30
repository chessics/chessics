'use client'

import type { CSSProperties } from 'react'
import { Chess } from 'chess.js'
import { useFocusWhenLost } from './focus'
import IntroBoard from './IntroBoard'
import ChessBoard from '@/components/workbench/ChessBoard'
import type { SessionSummary, Stakes } from '@/lib/training/summary'
import { returnDayLabel, returnLabel, stakesSentences } from '@/lib/training/summary'
import { reminderLabel, trainingCalendar } from '@/lib/training/calendar'
import { NOTHING_TO_TRAIN, NOTHING_TO_TRAIN_HINT, NOTHING_TO_TRAIN_TITLE, nothingServed } from '@/lib/training/empty'
import { reportHref } from '@/lib/training/report-scope'
import type { TrainingMode } from '@/lib/training/api-types'

function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })?.san ?? uci
  } catch {
    return uci
  }
}

function StakesStrip({ stakes }: { stakes: Stakes }) {
  const results = (['loss', 'draw', 'win'] as const).flatMap(r => Array<typeof r>(r === 'loss' ? stakes.lost : r === 'draw' ? stakes.drew : stakes.won).fill(r))
  return (
    <div className="stakes-strip" aria-hidden>
      {results.map((r, i) => (
        <div key={i} style={{ '--i': i } as CSSProperties} className={`stakes-bar is-trained is-${r}`} />
      ))}
    </div>
  )
}

interface SessionEndProps {
  openLoop: string
  summary?: SessionSummary
  onAgain: () => void
  size?: number
  report?: string | null
  mode?: TrainingMode
}

const CARD_GAP = 20

function heldAcross(count: number, size: number): number {
  if (size < 480 || count <= 2) return 2
  return count === 4 || (count > 4 && size < 700) ? 4 : 3
}

export function heldBoardSize(count: number, size: number): number {
  const across = heldAcross(count, size)
  return Math.floor((size - CARD_GAP * (across - 1)) / across / 8) * 8
}

export function heldBoardGap(count: number, size: number): number {
  const across = heldAcross(count, size)
  return Math.floor((size - heldBoardSize(count, size) * across) / (across - 1))
}

export default function SessionEnd({ openLoop, summary, onAgain, size = 560, report = null, mode = 'live' }: SessionEndProps) {
  const locked = summary?.locked_in ?? []
  const stakes = summary?.stakes ?? null
  const titleRef = useFocusWhenLost<HTMLHeadingElement>(openLoop)
  const empty = nothingServed(openLoop)
  const nextReturn = !empty && summary?.earliest_return_at ? new Date(summary.earliest_return_at) : null

  return (
    <div className="session-end">
      <div className="training-panel">
        <h1 ref={titleRef} tabIndex={-1} className="training-title focus-landing">
          {!empty ? 'Session done.' : openLoop === NOTHING_TO_TRAIN ? NOTHING_TO_TRAIN_TITLE : openLoop}
        </h1>

        {(!empty || openLoop === NOTHING_TO_TRAIN) && <p className="training-open-loop">{empty ? NOTHING_TO_TRAIN_HINT : openLoop}</p>}

        {nextReturn && (
          <div className="session-return">
            <a
              className="training-btn training-btn-quiet"
              href={`data:text/calendar;charset=utf-8,${encodeURIComponent(trainingCalendar(nextReturn, new Date()))}`}
              download="chessics-training.ics"
              title={`Adds ${returnDayLabel(nextReturn)} to your calendar`}
            >
              {reminderLabel(nextReturn, new Date())}
            </a>
          </div>
        )}

        <div className={`training-actions${report ? ' session-ways' : ''}`}>
          <a className="training-btn training-btn-primary" href={report ? reportHref(report) : '/workbench'}>
            Back to your report
          </a>
          {!empty && (
            <button className="training-btn training-btn-quiet" onClick={onAgain}>
              Another session
            </button>
          )}
          {report && (
            <a className="training-btn training-btn-quiet" href={mode === 'live' ? '/train' : '/dev/train'}>
              Train from all your games
            </a>
          )}
        </div>
      </div>

      <div className="session-evidence">
        {empty && <IntroBoard size={size} />}

        {locked.length > 0 && (
          <section className="session-section">
            <h2 className="session-section-title">Moves that held</h2>
            <div className="locked-grid" style={{ columnGap: heldBoardGap(locked.length, size) }}>
              {locked.map(l => (
                <figure key={l.position_id} className={`locked-card${heldBoardSize(locked.length, size) < 200 ? ' is-small' : ''}`} style={{ width: heldBoardSize(locked.length, size) }}>
                  <ChessBoard
                    fen={l.fen}
                    orientation={l.side_to_move}
                    size={heldBoardSize(locked.length, size)}
                    coordinates={false}
                    viewOnly
                    shapes={[{ orig: l.move.slice(0, 2), dest: l.move.slice(2, 4), brush: 'held', hilite: true }]}
                  />
                  <figcaption>
                    <span className="locked-move">{sanOf(l.fen, l.move)}</span>
                    <span className="locked-when">
                      {returnLabel(l)}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {stakes && (
          <section className="session-section">
            <h2 className="session-section-title">What these slips cost</h2>
            {(() => {
              const [first, second] = stakesSentences(stakes)
              return (
                <p className="stakes-headline">
                  {first} <strong>{second}</strong>
                </p>
              )
            })()}
            <StakesStrip stakes={stakes} />
          </section>
        )}
      </div>
    </div>
  )
}
