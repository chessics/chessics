'use client'

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { arrowOf, cornerOf, listenForMarks, marksFor, shownMarks, type Marks } from '@/lib/board/marks'

const AMBER = 'rgb(255, 170, 0)'
const RED = 'rgb(235, 97, 80)'
const SEEN = 0.8

export default function BoardMarks({ box, fen, orientation }: { box: RefObject<HTMLElement | null>; fen: string; orientation: 'white' | 'black' }) {
  const [over, setOver] = useState<HTMLElement | null>(null)
  useEffect(() => setOver(box.current), [box])
  const [drawn, setDrawn] = useState<Marks & { fen: string }>({ fen, marks: [], now: null })
  const latest = useRef({ fen, ...marksFor(drawn, fen) })
  latest.current = { fen, ...marksFor(drawn, fen) }

  useEffect(() => {
    if (!over || over.closest('a, button')) return
    return listenForMarks({
      host: over.closest<HTMLElement>('.course-stage') ?? over,
      win: window,
      box: () => over.getBoundingClientRect(),
      side: orientation,
      get: () => latest.current,
      put: next => setDrawn((latest.current = { fen: latest.current.fen, ...next })),
    })
  }, [over, orientation])

  if (!over) return null
  const shown = shownMarks(latest.current)
  const layer = (zIndex: number): CSSProperties => ({ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex })
  return createPortal(
    <>
      <svg viewBox="0 0 8 8" aria-hidden="true" data-board-marks="squares" style={layer(1)}>
        {shown.filter(m => m.from === m.to).map(m => {
          const [x, y] = cornerOf(m.from, orientation)
          return <rect key={m.from} x={x} y={y} width={1} height={1} fill={RED} fillOpacity={SEEN} shapeRendering="crispEdges" />
        })}
      </svg>
      <svg viewBox="0 0 8 8" aria-hidden="true" data-board-marks="arrows" style={layer(5)}>
        {shown.filter(m => m.from !== m.to).map(m => (
          <polygon key={m.from + m.to} points={arrowOf(m, orientation).map(p => p.join(',')).join(' ')} fill={AMBER} fillOpacity={SEEN} />
        ))}
      </svg>
    </>,
    over
  )
}
