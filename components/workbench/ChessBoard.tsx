'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import BoardMarks from '@/components/board/BoardMarks'
import { boardAnimation } from '@/lib/motion'
import { withGround } from '@/lib/board/ground'
import { playBoardSound, soundBetween } from '@/lib/board/sound'
import { enterArrows, type ArrowEntrance } from '@/lib/board/arrow-motion'

const useBoardEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface BoardShape {
  orig: string
  dest?: string
  brush: string
  hilite?: boolean
  width?: number
  enter?: ArrowEntrance
  wait?: number
}

function toDrawShape(s: BoardShape): DrawShape {
  return {
    orig: s.orig as Key,
    dest: s.dest as Key | undefined,
    brush: s.brush,
    ...(s.hilite || s.width ? { modifiers: { ...(s.hilite ? { hilite: true } : {}), ...(s.width ? { lineWidth: s.width } : {}) } } : {}),
  } as DrawShape
}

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
  const drawn = useRef<BoardShape[] | null>(null)

  const latestFen = useRef(fen)
  const startFen = useRef(from)
  const latestLastMove = useRef(lastMove)
  const latestShapes = useRef(shapes)
  latestFen.current = fen
  latestLastMove.current = lastMove
  latestShapes.current = shapes
  const latestOnReady = useRef(onReady)
  latestOnReady.current = onReady

  useBoardEffect(() => {
    if (!elRef.current) return
    let cancelled = false
    const own = document.createElement('div')
    own.style.cssText = 'position:relative;width:100%;height:100%'
    elRef.current.appendChild(own)
    let stopArrows = () => {}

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
          eraseOnClick: false,
          brushes: {
            green:  { key: 'green',  color: '#15781B', opacity: 0.8, lineWidth: 10 },
            red:    { key: 'red',    color: '#882020', opacity: 0.8, lineWidth: 10 },
            blue:   { key: 'blue',   color: '#003088', opacity: 0.8, lineWidth: 10 },
            yellow: { key: 'yellow', color: '#e68f00', opacity: 0.8, lineWidth: 10 },
            chain_root:    { key: 'chain_root',    color: '#c9a55c', opacity: 1,    lineWidth: 12 },
            chain_mid:     { key: 'chain_mid',     color: '#6a8fae', opacity: 0.55, lineWidth: 10 },
            chain_blunder: { key: 'chain_blunder', color: '#d04a60', opacity: 1,    lineWidth: 12 },
            brass:         { key: 'brass',         color: '#c9a55c', opacity: 1,    lineWidth: 12 },
            oxblood:       { key: 'oxblood',       color: '#c0455a', opacity: 0.8,  lineWidth: 10 },
            held:          { key: 'held',          color: '#2f6fd6', opacity: 1,    lineWidth: 15 },
            alsoHeld:      { key: 'alsoHeld',      color: '#2f6fd6', opacity: 0.7,  lineWidth: 10 },
            better:        { key: 'better',        color: '#2f6fd6', opacity: 1,    lineWidth: 8 },
            thread:        { key: 'thread',        color: '#f3ede2', opacity: 0.6,  lineWidth: 7 },
            mistake:       { key: 'mistake',       color: '#d6344f', opacity: 1,    lineWidth: 15 },
            unchecked:     { key: 'unchecked',     color: '#f3ede2', opacity: 0.9,  lineWidth: 11 },
          },
          shapes: latestShapes.current.map(toDrawShape),
        },
      })
      cgRef.current?.redrawAll()
      stopArrows = enterArrows(elRef.current, latestShapes.current)
      if (startFen.current) cgRef.current?.set({ fen: latestFen.current })
      startFen.current = undefined
      latestOnReady.current?.()
    })

    return () => {
      cancelled = true
      stopArrows()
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
      drawable: {
        shapes: shapes.map(toDrawShape),
      },
    })
    const before = drawn.current
    drawn.current = shapes
    if (!elRef.current || !before) return
    return enterArrows(elRef.current, shapes.filter(s => !before.some(b => b.orig === s.orig && b.dest === s.dest && b.brush === s.brush)))
  }, [fen, lastMove, shapes, quick, pace])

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
      />
      <BoardMarks box={elRef} fen={fen} orientation={orientation} />
    </>
  )
}
