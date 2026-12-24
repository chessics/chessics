'use client'

import { useEffect, useRef } from 'react'
import { loadPieces, paintBoard } from '@/components/analyze/paint-board'

const PICTURE = { board: 'r5k1/5ppp/8/8/3n4/2Q5/5PPP/5RK1', last: null }

export default function PuzzleOpener({ onOpen }: { onOpen: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    void loadPieces().then(() => {
      if (ref.current) paintBoard(ref.current, PICTURE, true, ref.current.offsetWidth * Math.min(2, window.devicePixelRatio || 1))
    }, () => {})
  }, [])
  return (
    <button type="button" onClick={onOpen} className="puzzle-opener" aria-expanded={false} data-testid="puzzle-open">
      <canvas ref={ref} className="board-placeholder" aria-hidden="true" />
      <span>Try a puzzle while you wait</span>
    </button>
  )
}
