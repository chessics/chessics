'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import type { PathBoard } from '@/lib/course/path-boards'
import { onReducedMotion, prefersReducedMotion } from '@/lib/motion'
import { Board, Plays, resultWord, shortDate } from './shared'
import './course.css'
import './path.css'

const MOVE_AT = 700
export const ARROW = 9
type Beat = 'before' | 'reply'

export const how = (g: { result: PathBoard['result']; playedAt: string | null }) => [resultWord(g.result), shortDate(g.playedAt)].filter(Boolean).join(', ')

export function GameRows({ boards, at, onShow }: { boards: readonly PathBoard[]; at: number; onShow: (i: number) => void }) {
  return (
  <ul className="path-games" aria-label="Your games on the board">
    {boards.map((r, i) => (
      <li key={`${r.gameId}:${r.ply}`}>
        <button type="button" aria-pressed={i === at} onClick={() => onShow(i)}>
          <span className="path-move">
            <Plays />
            {r.moveNumber}
            {r.san}
          </span>
          <span className={`path-takes${r.threat?.takes === 'mate' ? ' is-san' : ''}`}>{r.threat && (r.threat.takes === 'mate' ? r.threat.san : `${r.threat.takes[0].toUpperCase()}${r.threat.takes.slice(1)}`)}</span>
          <span className="path-who">{r.opponent && `against ${r.opponent}`}</span>
          <span className="path-when">{how(r)}</span>
        </button>
      </li>
    ))}
  </ul>
  )
}

export function GameStage({ board: b, plays, example = false }: { board: PathBoard; plays: number; example?: boolean }) {
  const [played, setPlayed] = useState<{ press: number; beat: Beat }>({ press: -1, beat: 'before' })
  const beat = played.press === plays ? played.beat : prefersReducedMotion() ? 'reply' : 'before'
  const [ready, setReady] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const onReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    if (!ready) return
    const setBeat = (to: Beat) => setPlayed({ press: plays, beat: to })
    if (prefersReducedMotion()) {
      setBeat('reply')
      stage.current?.animate?.([{ opacity: 0.4 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
      return
    }
    setBeat('before')
    const timer = window.setTimeout(() => setBeat('reply'), MOVE_AT)
    const stop = () => window.clearTimeout(timer)
    const off = onReducedMotion(() => {
      stop()
      setBeat('reply')
    })
    return () => {
      stop()
      off()
    }
  }, [ready, b, plays])

  const shapes = useMemo<BoardShape[]>(() => {
    if (beat === 'before') return []
    const out: BoardShape[] = [{ orig: b.from, dest: b.to, brush: 'mistake', width: ARROW }]
    if (b.threat) out.push({ orig: b.threat.from, dest: b.threat.to, brush: 'unchecked', width: ARROW })
    return out
  }, [beat, b])

  return (
    <div className="path-stage" ref={stage}>
      <Board
        key={`${b.gameId}:${b.ply}`}
        fen={beat === 'before' ? b.fen : b.after}
        color={b.color}
        lastMove={beat === 'before' ? b.lastMove : { from: b.from, to: b.to }}
        shapes={shapes}
        onReady={onReady}
        label={`${example ? 'An example' : 'Your game'} after ${b.moveNumber}${b.san}, from ${b.color}'s side. Red is your move${b.threat ? ', and the pale arrow is what they can play' : ''}.`}
      />
    </div>
  )
}
