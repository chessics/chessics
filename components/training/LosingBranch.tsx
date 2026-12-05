'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import ChessBoard from '@/components/workbench/ChessBoard'
import EvalBar from './EvalBar'
import { buildReplay, replayStatus } from '@/lib/training/replay'
import { standingClause, standingDirection } from '@/lib/training/reveal'
import { useFocusWhenLost } from './focus'
import { keyBelongsToControl } from '@/lib/training/shortcut'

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
  onDone: () => void
}

const REPLAY_COPY = {
  'same-move': { title: 'Same move as your game.', hint: 'Here is what happened next, move by move.' },
  watch: { title: 'What happened in your game', hint: 'Your game move, then how the game went from there.' },
  threat: { title: 'The threat', hint: "Your move, then your opponent's reply as the engine plays it." },
  alternative: { title: 'The engine’s reply', hint: 'Your move, then the line the engine found.' },
}

const HOLD_START_MS = 1400
const STEP_MS = 1500

const tone = standingDirection

function statusWords(word: string): string {
  const clause = standingClause(word, 'present')
  return clause.charAt(0).toUpperCase() + clause.slice(1)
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
    onDone()
  }, [onDone])

  useEffect(() => {
    if (!playing) return
    if (index >= last) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setIndex(i => Math.min(i + 1, last)), index === 0 ? HOLD_START_MS : STEP_MS)
    return () => clearTimeout(t)
  }, [index, playing, last])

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
  const shapes =
    index === 1 && frame.lastMove
      ? [{ orig: frame.lastMove[0], dest: frame.lastMove[1], brush: ownMove ? 'unchecked' : 'mistake', hilite: true }]
      : []

  return (
    <>
      <div className="replay-board">
        <ChessBoard fen={frame.fen} orientation={orientation} lastMove={frame.lastMove} shapes={shapes} size={size} />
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
          <span className="replay-status-label">{status.label}</span>
          <span className={`replay-status-word is-${tone(now)}`}>{statusWords(now)}</span>
        </div>

        <ol className="replay-moves" aria-live="polite">
          {frames.slice(1, index + 1).map((f, i) => (
            <li key={i} className={i + 1 === index ? 'is-current' : undefined}>
              <span className="replay-san">
                {f.ply!.label} {f.ply!.san}
              </span>
              <span className={`replay-who is-${f.ply!.mover}`}>{f.ply!.mover === 'you' ? 'you' : 'opponent'}</span>
              <span className="replay-after">
                {f.ply!.event && <span className="replay-event">{f.ply!.event}</span>}
                {f.ply!.standing && <span className={`replay-standing is-${tone(f.ply!.standing)}`}>{f.ply!.standing}</span>}
              </span>
            </li>
          ))}
          {index === 0 && <li className="replay-waiting">{ownMove ? 'Your move is next.' : 'Your game move is next.'}</li>}
        </ol>

        <div className="replay-controls">
          <button className="replay-icon" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous move">
            <ChevronLeft size={18} />
          </button>
          <button className="replay-icon" onClick={togglePlay} aria-label={index >= last ? 'Replay' : playing ? 'Pause' : 'Play'}>
            {index >= last ? <RotateCcw size={16} /> : playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button className="replay-icon" onClick={() => step(1)} disabled={index >= last} aria-label="Next move">
            <ChevronRight size={18} />
          </button>
          <span className="replay-keys">← → to step, space to pause</span>
        </div>

        <div className="training-actions">
          <button
            className={`training-btn ${index >= last ? 'training-btn-primary' : ''}`}
            onClick={finish}
          >
            {context !== 'same-move'
              ? 'Back to the answer'
              : index >= last
                ? 'See the answer'
                : 'Skip to the answer'}
          </button>
        </div>
      </div>
    </>
  )
}
