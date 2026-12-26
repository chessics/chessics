'use client'

import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import PlayBoard from '@/components/play/PlayBoard'
import { evalToWhitePercent } from '@/lib/review/eval-words'
import { Button } from './controls'
import { previewStops, type Stop } from './opera-game'

export default function BoardPreview() {
  const stops = useMemo(previewStops, [])
  const [at, setAt] = useState(0)
  const [own, setOwn] = useState<Stop | null>(null)
  const [size, setSize] = useState(0)
  const [spoken, setSpoken] = useState('')
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = frame.current
    if (!el) return
    const measure = () => setSize(Math.floor(el.clientWidth / 8) * 8)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const now = own ?? stops[at]
  const over = !own && at === stops.length - 1

  function play(uci: string) {
    const game = new Chess(now.fen)
    let made
    try {
      made = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
    } catch {
      return
    }
    if (!own && stops[at + 1]?.fen === made.after) return setAt(at + 1)
    const [, side, , , , number] = now.fen.split(' ')
    setOwn({ fen: made.after, last: [made.from, made.to], move: `${number}${side === 'b' ? '…' : '.'} ${made.san}` })
  }

  return (
    <div className="set-board">
      <div className="set-board-set">
        <span className="set-board-eval" aria-hidden data-none={own ? '' : undefined} style={size ? { height: size } : undefined}>
          <i style={{ transform: `scaleY(${evalToWhitePercent(stops[at].cp) / 100})` }} />
        </span>
        <div ref={frame} className="set-board-frame">
          {size > 0 && (
            <PlayBoard
              fen={now.fen}
              orientation="white"
              movingSide={now.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
              lastMove={now.last}
              canMove
              size={size}
              onMove={play}
              onAnnounce={setSpoken}
            />
          )}
        </div>
      </div>
      <div className="set-board-foot" style={size ? { maxWidth: `calc(${size}px + var(--eval-room))` } : undefined}>
        <p>
          <span className="set-board-move">{now.move}</span>
          <span className="set-hint">{own ? 'Your own line' : 'Morphy, Paris 1858'}</span>
        </p>
        {own
          ? <Button onClick={() => setOwn(null)}>Back to the game</Button>
          : <Button onClick={() => setAt(over ? 0 : at + 1)}>{over ? 'Start again' : 'Next move'}</Button>}
      </div>
      <p className="sr-only" aria-live="polite">{spoken}</p>
    </div>
  )
}
