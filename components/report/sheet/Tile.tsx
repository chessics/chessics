'use client'

import { memo, useEffect, useLayoutEffect, useRef } from 'react'
import { loadPieces, paintBoard } from '@/components/analyze/paint-board'
import { usePrefs } from '@/lib/settings/store'
import { CROP, drawnReply, markedSquare, type Look } from '@/lib/report/sheet'
import type { PlayedBoard } from '@/lib/report/blunder-report'
import { paintArrow, paintSquare } from './MoveArrow'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
let ready: string | null = null

const Tile = memo(function Tile({ board, look }: { board: PlayedBoard | null; look: Look | null }) {
  const { shows, crop } = look ?? { shows: 'yours', crop: null }
  const canvas = useRef<HTMLCanvasElement>(null)
  const { prefs: { pieces, board: wood } } = usePrefs()
  useIsoLayoutEffect(() => {
    const el = canvas.current
    if (!el || !board) return
    let on = true
    const paint = () => {
      const side = parseFloat(getComputedStyle(el).width) || el.clientWidth
      if (!on || side < 1) return
      const marked = markedSquare(board, shows === 'lost')
      const reply = shows === 'yours' ? null : drawnReply(board)
      let square = 0
      paintBoard(el, { board: (board.after ?? board.fen).split(' ')[0]!, last: null } as Parameters<typeof paintBoard>[1], board.orientation === 'black', side * Math.min(3, window.devicePixelRatio || 1), (ctx, sq) => {
        square = sq
        if (marked) paintSquare(ctx, sq, marked, board.orientation)
      })
      const ctx = el.getContext('2d')
      if (!ctx) return
      if (reply) paintArrow(ctx, square, reply.from, reply.to, board.orientation, 'theirs')
      else paintArrow(ctx, square, board.from, board.to, board.orientation, 'yours')
      el.dataset.painted = ''
    }
    if (ready === pieces) {
      el.dataset.again = ''
      return paint()
    }
    void loadPieces().then(() => { ready = pieces; paint() }, () => undefined)
    return () => { on = false }
  }, [board, pieces, wood, crop, shows])
  if (!board) return null
  const part = (n: number) => `${(n / CROP) * 100}%`
  return <canvas ref={canvas} aria-hidden="true" style={crop ? { inset: 'auto', left: part(-crop[0]), top: part(-crop[1]), width: part(8), height: part(8) } : undefined} />
})
export default Tile
