'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { arrowOf, cornerOf, listenForMarks, marksFor, shownMarks, type Marks } from '@/lib/board/marks'

const AMBER = '#ffa51f'
const EDGE = '#2a1a08'

export default function BoardMarks({ box, fen, orientation }: { box: RefObject<HTMLElement>; fen: string; orientation: 'white' | 'black' }) {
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
  const points = (list: Array<[number, number]>) => list.map(p => p.join(',')).join(' ')
  return createPortal(
    <svg viewBox="0 0 8 8" aria-hidden="true" data-board-marks="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}>
      {shownMarks(latest.current).map(m => {
        if (m.from === m.to) {
          const [x, y] = cornerOf(m.from, orientation)
          return <rect key={m.from} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} fill={AMBER} fillOpacity={0.3} stroke={AMBER} strokeWidth={0.08} />
        }
        const { shaft, head } = arrowOf(m, orientation)
        return (
          <g key={m.from + m.to} opacity={0.88} fill="none" strokeLinejoin="miter">
            <polyline points={points(shaft)} stroke={EDGE} strokeWidth={0.23} />
            <polygon points={points(head)} fill={EDGE} stroke={EDGE} strokeWidth={0.06} />
            <polyline points={points(shaft)} stroke={AMBER} strokeWidth={0.17} />
            <polygon points={points(head)} fill={AMBER} />
          </g>
        )
      })}
    </svg>,
    over
  )
}
