'use client'

import { pref } from '@/lib/settings/store'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import EvalBar from './EvalBar'
import { buildReplay, replayStatus } from '@/lib/training/replay'
import { replayWait } from '@/lib/training/replay-pace'
import { newStanding } from '@/lib/training/brief'
import { standingClause, standingDirection } from '@/lib/training/reveal'
import { useFocusWhenLost } from './focus'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import { keepAboveFoot } from './keepAboveFoot'

interface LosingBranchProps {
  fen: string
  orientation: 'white' | 'black'
  rootMoveUci: string
  line: string[]
  evals: number[]
  startEvalCp: number
  rootEvalCp?: number
  size: number
  context: 'same-move' | 'watch' | 'threat' | 'alternative'
  onDone: (fen: string) => void
}

const REPLAY_COPY = {
  'same-move': { title: 'Same move as your game.', hint: 'Here is what happened next, move by move.' },
  watch: { title: 'What happened in your game', hint: 'Your game move, then how the game went from there.' },
  threat: { title: 'The threat', hint: "Your move, then your opponent's reply as the engine plays it." },
  alternative: { title: 'The engine’s reply', hint: 'Your move, then the line the engine found.' },
}

const tone = standingDirection

function statusWords(word: string): string {
  const clause = standingClause(word, 'present')
  return (clause.charAt(0).toUpperCase() + clause.slice(1)).replace(/'/g, '’')
}

export default function LosingBranch({
  fen,
  orientation,
  rootMoveUci,
  line,
  evals,
  startEvalCp,
  rootEvalCp,
  size,
  context,
  onDone,
}: LosingBranchProps) {
  const frames = useMemo(
    () => buildReplay(fen, rootMoveUci, line, evals, startEvalCp, rootEvalCp),
    [fen, rootMoveUci, line, evals, startEvalCp, rootEvalCp]
  )
  const last = frames.length - 1
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const doneRef = useRef(false)
  const titleRef = useFocusWhenLost<HTMLParagraphElement>(context)
  const mountedAt = useRef(performance.now())

  const finish = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    onDone(frames[index].fen)
  }, [onDone, frames, index])

  useEffect(() => {
    if (!playing) return
    if (index >= last) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setIndex(i => Math.min(i + 1, last)), replayWait(index, pref('replay')))
    return () => clearTimeout(t)
  }, [index, playing, last])

  const currentRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    keepAboveFoot(currentRef.current)
  }, [index])

  const step = (d: number) => {
    setPlaying(false)
    setIndex(i => Math.max(0, Math.min(last, i + d)))
  }
  const togglePlay = () => {
    if (index >= last) {
      setIndex(0)
      setPlaying(true)
    } else setPlaying(p => !p)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && keyBelongsToControl(e.target)) return
      if (e.key === 'Enter' && (e.repeat || performance.now() - mountedAt.current < 400)) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === ' ') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'Enter') finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const frame = frames[index]
  const status = replayStatus(frames, index, startEvalCp)
  const now = status.standing

  const ownMove = context === 'threat' || context === 'alternative'
  const rootMove = frames[1]?.lastMove
  const shapes: BoardShape[] =
    index <= 1 && rootMove
      ? [
          {
            orig: rootMove[0],
            dest: rootMove[1],
            brush: ownMove ? 'unchecked' : 'mistake',
            hilite: true,
            width: 10,
            ...(context === 'same-move' && index === 0 ? { enter: 'ink' as const } : {}),
          },
        ]
      : []

  return (
    <>
      <div className="replay-board">
        <ChessBoard sounds fen={frame.fen} orientation={orientation} lastMove={frame.lastMove} shapes={shapes} size={size} />
        <EvalBar cp={frame.cp} height={size} />
      </div>

      <div className="training-panel replay-panel">
        <div>
          <p ref={titleRef} tabIndex={-1} className="training-verdict focus-landing">
            {REPLAY_COPY[context].title}
          </p>
          <p className="training-hint">
            {REPLAY_COPY[context].hint}
          </p>
        </div>

        <div className="replay-status">
          <span className="replay-status-label">
            {status.label.replace(' your move', '')}
            {status.label.endsWith(' your move') && <span className="label-wide"> your move</span>}
          </span>
          <span className={`replay-status-word is-${tone(now)}`}>{statusWords(now)}</span>
        </div>

        <ol className="replay-moves" aria-live="polite">
          {frames.slice(1, index + 1).map((f, i) => (
            <li key={i} ref={i + 1 === index ? currentRef : undefined} className={i + 1 === index ? 'is-current' : undefined}>
              <span className="replay-san">
                {f.ply!.label} {f.ply!.san}
              </span>
              <span className={`replay-who is-${f.ply!.mover}`}>{f.ply!.mover === 'you' ? 'you' : 'opponent'}</span>
              <span className="replay-after">
                {f.ply!.event && <span className="replay-event">{f.ply!.event}</span>}
                {newStanding(frames, i + 1) && <span className={`replay-standing is-${tone(f.ply!.standing!)}`}>{f.ply!.standing}</span>}
              </span>
            </li>
          ))}
          {index === 0 && ownMove && <li className="replay-waiting">Your move is next.</li>}
        </ol>

        <div className="training-actions">
          <div className="replay-controls">
            <button className="replay-icon" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous move" aria-keyshortcuts="ArrowLeft" title="Back (←)">
              <ChevronLeft size={18} />
            </button>
            <button className="replay-icon" onClick={togglePlay} aria-label={index >= last ? 'Replay' : playing ? 'Pause' : 'Play'} aria-keyshortcuts="Space" title={playing ? 'Pause (space)' : 'Play (space)'}>
              {index >= last ? <RotateCcw size={16} /> : playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button className="replay-icon" onClick={() => step(1)} disabled={index >= last} aria-label="Next move" aria-keyshortcuts="ArrowRight" title="Forward (→)">
              <ChevronRight size={18} />
            </button>
          </div>
          <button
            className={`training-btn ${index >= last ? 'training-btn-primary' : ''}`}
            onClick={finish}
          >
            {context !== 'same-move'
              ? 'Back to the answer'
              : index >= last
                ? 'See the answer'
                : <span>Skip<span className="label-wide"> to the answer</span></span>}
          </button>
        </div>
      </div>
    </>
  )
}
