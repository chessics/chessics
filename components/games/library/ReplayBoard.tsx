'use client'

import dynamic from 'next/dynamic'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import { moveLabel, type GameReplay } from '@/lib/games/replay'

const ChessBoard = dynamic(() => import('@/components/workbench/ChessBoard'), { ssr: false })

export const PLAY_MS = 620
const WAIT_MS = 300

export default function ReplayBoard({ replay, orientation, waiting = false, pace = WAIT_MS, controls = true }: {
  replay: GameReplay | null
  orientation: 'white' | 'black'
  waiting?: boolean
  pace?: number
  controls?: boolean
}) {
  const last = replay ? replay.sans.length : 0
  const [at, setAt] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const play = waiting && !prefersReducedMotion()
    setPlaying(play)
    setAt(play ? 0 : null)
  }, [waiting, replay])

  const ply = at === null ? last : Math.min(at, last)
  useEffect(() => {
    if (!playing || last === 0) return
    if (ply >= last && !waiting) return setPlaying(false)
    const t = setTimeout(() => setAt(ply >= last ? 0 : ply + 1), ply >= last ? 1600 : waiting ? pace : PLAY_MS)
    return () => clearTimeout(t)
  }, [playing, ply, last, waiting, pace])

  const Icon = playing ? Pause : ply >= last ? RotateCcw : Play
  const label = !replay ? '' : ply === 0 ? 'Start' : moveLabel(replay.sans[ply - 1], ply)
  return (
    <div className="lib-replay">
      <div className="lib-replay-board board-placeholder" aria-hidden="true">
        {replay && (
          <ChessBoard
            fen={replay.boards[ply]}
            orientation={orientation}
            lastMove={ply > 0 ? replay.squares[ply - 1] : null}
            size="100%"
            coordinates={false}
            viewOnly
          />
        )}
      </div>
      {controls && (
        <div className="lib-replay-controls" data-empty={replay ? undefined : ''}>
          <button
            type="button"
            className="lib-replay-play"
            aria-label={playing ? 'Pause' : ply >= last ? 'Play the game from the start' : 'Play'}
            onClick={() => {
              if (!playing && ply >= last) setAt(0)
              setPlaying(!playing)
            }}
          >
            <Icon size={15} aria-hidden />
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(last, 1)}
            value={ply}
            aria-label="Move"
            aria-valuetext={label}
            style={{ '--played': last ? ply / last : 0 } as React.CSSProperties}
            onChange={(e) => {
              setPlaying(false)
              setAt(Number(e.target.value))
            }}
          />
          <span className="lib-replay-move">{label}</span>
        </div>
      )}
    </div>
  )
}
