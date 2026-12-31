'use client'

import { useEffect, useRef } from 'react'
import { loadPieces, paintBoard } from '@/components/analyze/paint-board'
import { paintArrow } from '@/components/report/sheet/MoveArrow'
import { boardText } from '@/lib/board/board-text'
import type { FeedbackBoard } from '@/lib/feedback/message'

export default function PinnedBoard({ board }: { board: FeedbackBoard }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let on = true
    void loadPieces().then(() => {
      const el = canvas.current
      if (!on || !el) return
      const px = el.clientWidth * Math.min(3, window.devicePixelRatio || 1)
      let square = 0
      paintBoard(el, { board: board.fen.split(' ')[0]!, last: board.last ?? null } as Parameters<typeof paintBoard>[1], board.side === 'black', px, (_, sq) => { square = sq })
      const ctx = el.getContext('2d')
      if (ctx && board.arrow) paintArrow(ctx, square, board.arrow[0], board.arrow[1], board.side, 'yours')
    }, () => undefined)
    return () => { on = false }
  }, [board])
  return <canvas ref={canvas} role="img" aria-label={boardText(board.fen)} />
}
