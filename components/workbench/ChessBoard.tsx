'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import BoardArrows, { type BoardShape } from '@/components/board/BoardArrows'
import BoardMarks from '@/components/board/BoardMarks'
import { boardAnimation } from '@/lib/motion'
import { withGround } from '@/lib/board/ground'
import { playBoardSound, soundBetween } from '@/lib/board/sound'

const useBoardEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type { BoardShape }

interface ChessBoardProps {
  from?: string
  fen: string
  orientation?: 'white' | 'black'
  lastMove?: [string, string] | null
  shapes?: BoardShape[]
  size: number | '100%'
  coordinates?: boolean
  onReady?: () => void
  viewOnly?: boolean
  quick?: boolean
  pace?: number
  sounds?: boolean
}

export default function ChessBoard({
  fen,
  from,
  orientation = 'white',
  lastMove = null,
  shapes = [],
  size,
  coordinates = true,
  onReady,
  viewOnly = false,
  quick = false,
  pace = 200,
  sounds = false,
}: ChessBoardProps) {
  const elRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cgRef = useRef<any>(null)
  const [ready, setReady] = useState(false)

  const latestFen = useRef(fen)
  const startFen = useRef(from)
  const latestLastMove = useRef(lastMove)
  latestFen.current = fen
  latestLastMove.current = lastMove
  const latestOnReady = useRef(onReady)
  latestOnReady.current = onReady

  useBoardEffect(() => {
    if (!elRef.current) return
    let cancelled = false
    const own = document.createElement('div')
    own.style.cssText = 'position:relative;width:100%;height:100%'
    elRef.current.appendChild(own)

    withGround(({ Chessground }) => {
      if (cancelled || !elRef.current) return

      cgRef.current?.destroy()
      cgRef.current = Chessground(own, {
        fen: startFen.current ?? latestFen.current,
        orientation,
        coordinates,
        viewOnly,
        movable: { free: false, color: undefined },
        draggable: { enabled: false },
        selectable: { enabled: false },
        animation: boardAnimation(pace),
        highlight: { lastMove: true, check: false },
        lastMove: latestLastMove.current
          ? (latestLastMove.current as [Key, Key])
          : undefined,
        drawable: {
          enabled: false,
        },
      })
      cgRef.current?.redrawAll()
      setReady(true)
      if (startFen.current) cgRef.current?.set({ fen: latestFen.current })
      startFen.current = undefined
      latestOnReady.current?.()
    })

    return () => {
      cancelled = true
      cgRef.current?.destroy()
      cgRef.current = null
      own.remove()
    }
  }, [orientation]) // eslint-disable-line react-hooks/exhaustive-deps

  const heard = useRef(fen)
  useEffect(() => {
    const before = heard.current
    heard.current = fen
    if (sounds && !quick) playBoardSound(soundBetween(before, fen))
  }, [fen, sounds, quick])

  useEffect(() => {
    if (!cgRef.current) return
    cgRef.current.set({
      fen,
      lastMove: lastMove ? (lastMove as [Key, Key]) : undefined,
      animation: quick ? { enabled: false } : boardAnimation(pace),
    })
  }, [fen, lastMove, quick, pace])

  const drawnSize = useRef(size)
  useEffect(() => {
    if (drawnSize.current === size) return
    drawnSize.current = size
    cgRef.current?.redrawAll()
  }, [size])

  return (
    <>
      <div
        ref={elRef}
        style={{
          width: size,
          height: size,
          display: 'block',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {ready && <BoardArrows shapes={shapes} orientation={orientation} />}
      </div>
      <BoardMarks box={elRef} fen={fen} orientation={orientation} />
    </>
  )
}
