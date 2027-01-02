'use client'

import { useEffect, type ReactNode } from 'react'
import { useFocusWhenLost } from './focus'
import { Chess } from 'chess.js'
import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import type { CommitResponse } from '@/lib/training/api-types'
import {
  ARROW_KEY,
  revealArrows,
  revealLines,
  immediateGameConsequence,
  revealVerdict,
  squaresNamed,
  type RevealKind,
} from '@/lib/training/reveal'
import { bestMoveAside, briefLines, briefReason } from '@/lib/training/brief'
import { shorterLast } from '@/lib/board/arrow-motion'
import { withLitSquares } from '@/lib/board/squares'
import { returnLabel } from '@/lib/training/summary'
import { tagLabel } from '@/lib/training/session'
import { GOAL_LABEL, reasonWords, type CheckStatus, type GoalCheck } from '@/lib/training/reason'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import { scrollBehavior } from '@/lib/motion'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import NearYou from '@/components/maia/NearYou'
import ShareButton from './ShareButton'
import type { ShareMode } from '@/lib/share/api-types'

interface RevealProps {
  children?: ReactNode
  stage?: boolean
  fen: string
  orientation: 'white' | 'black'
  kind: RevealKind
  commit: Omit<CommitResponse, 'under_floor'>
  showGameMove?: boolean
  awaitingReply?: boolean
  chosenMove: string | null
  size: number
  watched: boolean
  seen?: boolean
  from?: string
  nextLabel: string
  onNext: () => void
  onWatch: () => void
  onThreat?: () => void
  onWatchAlternative?: () => void
  playHref?: string | null
  onPlay?: () => void
  share?: { mode: ShareMode; positionId: string } | null
  onCounterfactual?: () => void
}

const BRUSH = {
  held: 'held',
  also_held: 'alsoHeld',
  mistake: 'mistake',
  yours: 'unchecked',
  unchecked: 'unchecked',
} as const

function sanOf(fen: string, uci: string | null): string | null {
  if (!uci) return null
  try {
    const m = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
    return m?.san ?? null
  } catch {
    return null
  }
}

function sanAfter(fen: string, first: string, reply: string): string | null {
  try {
    const c = new Chess(fen)
    c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] ?? 'q' })
    return c.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] ?? 'q' })?.san ?? null
  } catch {
    return null
  }
}

function keyLabel(label: string, standing: string | null): ReactNode {
  const [name, note] = label.replace(/\)$/, '').split(' (')
  const aside = standing ?? note
  return aside ? <>{name} <small>{aside.replace(' by the engine', '')}</small></> : name
}

function entrance(own: boolean, afterReplay: boolean): Pick<BoardShape, 'enter' | 'wait'> {
  if (own) return afterReplay ? {} : { enter: 'ink' }
  return afterReplay ? { enter: 'draw', wait: 250 } : { enter: 'draw' }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function checkWords(c: GoalCheck): string {
  const words: Record<CheckStatus, string> = {
    served: 'does it',
    not_served: "doesn't",
    not_evaluable: `can't be tested${c.note ? ` (${c.note})` : ''}`,
    unavailable: 'no engine answer',
  }
  const numbers = c.detail ? ` · ${Object.entries(c.detail).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ')}` : ''
  return `${words[c.status]}${numbers}`
}

export default function Reveal({ fen, orientation, kind, commit, showGameMove = false, awaitingReply = false, chosenMove, size, watched, seen = false, from, nextLabel, onNext, onWatch, onThreat, onWatchAlternative, playHref = null, onPlay, share = null, onCounterfactual, stage = false, children }: RevealProps) {
  const chosenSan = sanOf(fen, chosenMove)
  const consequence = immediateGameConsequence(fen, commit.root_move_uci, commit.refutation_line)
  const moveLines = (stage ? briefLines : revealLines)(kind, commit, chosenSan, awaitingReply ? `In your game you played ${commit.root_move_san}.` : consequence)
  const quotes = (text: string) => (stage ? text.replace(/'/g, '’') : text)
  const watchLabel = stage ? 'See your game' : 'See what happened in your game'
  const bestAside = bestMoveAside(kind, commit, chosenSan)
  const reason = commit.reason ?? null
  const sameMove = chosenMove !== null && commit.best_move !== null && chosenMove.slice(0, 4) === commit.best_move.slice(0, 4)
  const said = reason ? reasonWords(reason, chosenSan, commit.best_move_san, sameMove) : null
  const reasonText = said && stage ? { ...said, lines: briefReason(said.lines) } : said
  const threat = reason?.checks?.threat ?? null
  const threatSan = threat && chosenMove ? sanAfter(fen, chosenMove, threat.move) : null
  const lines = [...(reasonText?.lines ?? []), ...moveLines]

  const verdictRef = useFocusWhenLost<HTMLParagraphElement>(commit.position_id)
  const arrows = revealArrows(kind, commit, chosenMove, showGameMove)
  const arrowShapes: BoardShape[] = shorterLast(arrows).map(a => ({
    orig: a.from,
    dest: a.to,
    brush: BRUSH[a.role],
    ...(stage ? { width: a.role === 'held' ? 12 : 10 } : {}),
    ...(stage && !seen ? entrance(chosenMove?.slice(0, 4) === `${a.from}${a.to}`, watched) : {}),
  }))

  const shapes = withLitSquares(arrowShapes, squaresNamed(lines.join(' ')))

  const hasLine = commit.refutation_line.length > 0 && commit.root_move_uci !== null
  const watchFirst = hasLine && !watched && kind !== 'correct'

  useEffect(() => {
    const mountedAt = performance.now()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || performance.now() - mountedAt < 400 || keyBelongsToControl(e.target)) return
      e.preventDefault()
      if (watchFirst) onWatch()
      else onNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext, onWatch, watchFirst])

  const r = commit.recurrence
  const sanFor = (role: keyof typeof BRUSH) => {
    if (role === 'held') return commit.best_move_san
    if (role === 'mistake') return commit.root_move_san
    return chosenSan
  }
  const g = commit.grading
  const signed = (cp: number) => `${cp > 0 ? '+' : ''}${cp} cp`

  const reasonBlock = reasonText?.declared && reasonText.lines.length > 0 && (
      <div className="training-reason">
        <p className="training-reason-declared">{reasonText.declared}</p>
        {reasonText.lines.map(line => (
          <p key={line} className="training-sentence">{quotes(line)}</p>
        ))}
      </div>
    )

  const returns = commit.next_return && <p className="training-hint training-return">{quotes(returnLabel(commit.next_return))}</p>

  return (
    <div className="training-grid" data-stage="reveal">
      <ChessBoard fen={fen} from={from} orientation={orientation} shapes={shapes} size={size} />

      <div className="training-panel training-reveal-panel">
        <p ref={verdictRef} tabIndex={-1} className={`training-verdict training-verdict-${kind} focus-landing`}>
          {quotes(revealVerdict(kind))}
        </p>

        {!stage && returns}

        {!stage && reasonBlock}

        <ul className="training-key" aria-label="What the arrows mean">
          {arrows.map(a => (
            <li key={a.role}>
              <span className={`training-swatch training-swatch-${a.role}`} aria-hidden />
              <span className="training-key-label">{stage ? keyLabel(ARROW_KEY[a.role], a.role === 'held' ? bestAside : null) : ARROW_KEY[a.role]}</span>
              <span className="training-key-move">{sanFor(a.role)}</span>
            </li>
          ))}
        </ul>

        <div className="training-lines">
          {moveLines.map(line => (
            <p key={line} className="training-sentence">{quotes(line)}</p>
          ))}
        </div>

        {stage && reasonBlock}

        {stage && commit.near_you && <NearYou near={commit.near_you} />}

        {!consequence && r && r.games_analysed > 0 && (
          <p className="training-recurrence">
            {stage
              ? `${capitalise(tagLabel(r.tag))}: ${r.games_with_tag} of your ${r.games_analysed} games.`
              : `${capitalise(tagLabel(r.tag))}: the same kind of slip shows up in ${r.games_with_tag} of your ${r.games_analysed} games.`}
            {!stage && r.exposure_ordinal > 1 && ` You've seen this position ${r.exposure_ordinal} times now.`}
          </p>
        )}

        {stage && returns}

        <div className="training-actions">
          {watchFirst ? (
            <>
              <button className="training-btn training-btn-primary" onClick={onWatch}>
                {watchLabel}
              </button>
              <button className="training-btn training-btn-quiet" data-training-next onClick={onNext}>
                {nextLabel}
              </button>
            </>
          ) : (
            <>
              <button className="training-btn training-btn-primary" data-training-next onClick={onNext}>
                {nextLabel}
              </button>
              {hasLine && (
                <button className="training-btn training-btn-quiet" onClick={onWatch}>
                  {watched ? 'Watch again' : watchLabel}
                </button>
              )}
            </>
          )}
        </div>

        {(onWatchAlternative || threat || playHref || onCounterfactual || share) && (
        <div className="training-more">
          {onWatchAlternative && chosenSan && (
            <button className="training-btn training-btn-quiet" onClick={onWatchAlternative}>
              See the reply to {chosenSan}
            </button>
          )}
          {threat && onThreat && (
            <button className="training-btn training-btn-quiet" onClick={onThreat}>
              See the threat{threatSan ? `: ${threatSan}` : ''}
            </button>
          )}
          {playHref && (
            <a className="training-btn training-btn-quiet" href={playHref} onClick={onPlay} data-testid="play-it-out">
              Play from here
            </a>
          )}
          {onCounterfactual && (
            <button className="training-btn training-btn-quiet" onClick={onCounterfactual} data-testid="counterfactual-open">
              Play on from {commit.best_move_san ?? 'the move that held'}
            </button>
          )}
          {share && <ShareButton mode={share.mode} positionId={share.positionId} />}
        </div>
        )}

        <div className="training-last">
        <details
          className="training-receipt"
          onToggle={e => {
            if (stage && e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
          }}
        >
          <summary>Receipt</summary>
          <dl>
            <dt>Engine</dt>
            <dd>{commit.receipt.engine ?? 'unknown'}</dd>
            <dt>Depth</dt>
            <dd>{commit.receipt.depth ?? 'unknown'}</dd>
            <dt>Eval here, your side</dt>
            <dd>{commit.receipt.eval_cp === null ? 'unknown' : `${commit.receipt.eval_cp > 0 ? '+' : ''}${commit.receipt.eval_cp} cp`}</dd>
            {!awaitingReply && <>
              <dt>Eval at the end of the line</dt>
              <dd>
                {commit.refutation_evals.length > 0
                  ? `${commit.refutation_evals[commit.refutation_evals.length - 1] > 0 ? '+' : ''}${commit.refutation_evals[commit.refutation_evals.length - 1]} cp`
                  : 'no line stored'}
              </dd>
            </>}
            <dt>Best move</dt>
            <dd>{commit.best_move_san ?? 'none'}</dd>
            {g?.method === 'engine' && g.chosen_eval_cp !== null && g.best_eval_cp !== null && (
              <>
                <dt>Your move, checked</dt>
                <dd>
                  {chosenSan}: {signed(g.chosen_eval_cp)} against {signed(g.best_eval_cp)} for{' '}
                  {commit.best_move_san ?? 'the best move'}, your side
                </dd>
                <dt>Checked by</dt>
                <dd>
                  {g.engine}
                  {g.depth ? `, depth ${g.depth}` : ''}; counts as right within 50 cp of the best move
                </dd>
              </>
            )}
            {g?.method === 'unavailable' && (
              <>
                <dt>Your move, checked</dt>
                <dd>not checked: the engine gave no usable answer</dd>
              </>
            )}
            {reason?.declared_goal && (
              <>
                <dt>Your reason</dt>
                <dd>{GOAL_LABEL[reason.declared_goal]}</dd>
              </>
            )}
            {reason?.checks && (
              <>
                <dt>Checked on {commit.best_move_san ?? 'the best move'}</dt>
                <dd>{checkWords(reason.checks.best)}</dd>
                {!sameMove && (
                  <>
                    <dt>Checked on {chosenSan ?? 'your move'}</dt>
                    <dd>{checkWords(reason.checks.chosen)}</dd>
                  </>
                )}
                <dt>Reason checked by</dt>
                <dd>
                  {reason.checks.engine}
                  {reason.checks.depth ? `, depth ${reason.checks.depth}` : ''}; a free move counts above 50 cp
                </dd>
                {threat && (
                  <>
                    <dt>The threat</dt>
                    <dd>
                      {threatSan ?? threat.move}, then {threat.eval_after_cp > 0 ? '+' : ''}
                      {threat.eval_after_cp} cp, your side
                    </dd>
                  </>
                )}
              </>
            )}
            <dt>Your game</dt>
            <dd>{commit.root_move_san}</dd>
            {!awaitingReply && <>
              <dt>Pattern</dt>
              <dd>{commit.receipt.tag ? tagLabel(commit.receipt.tag) : 'untagged'}</dd>
              <dt>Chain span</dt>
              <dd>{commit.receipt.span_plies} plies</dd>
            </>}
            {r && (
              <>
                <dt>Recurrence</dt>
                <dd>
                  pattern at a chain root in {r.games_with_tag} of {r.games_analysed} analysed games;
                  this position served {r.exposure_ordinal} {r.exposure_ordinal === 1 ? 'time' : 'times'}
                </dd>
              </>
            )}
          </dl>
        </details>
        <FeedbackButton
          signedIn
          className="training-report"
          about={() => ({
            board: { fen, side: orientation, arrow: commit.root_move_uci ? [commit.root_move_uci.slice(0, 2), commit.root_move_uci.slice(2, 4)] : undefined },
            facts: [
              `Training position ${commit.position_id}`,
              `Drawn: ${chosenSan ?? 'nothing'}. In the game: ${commit.root_move_san}. Best: ${commit.best_move_san ?? 'none'}.`,
              `The page said: ${[revealVerdict(kind), ...lines].join(' ')}`,
            ],
          })}
        >
          Report a problem
        </FeedbackButton>
        </div>
        {children}
      </div>
    </div>
  )
}
