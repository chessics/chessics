'use client'

import ChessBoard from '@/components/workbench/ChessBoard'
import { cornerOf } from '@/lib/board/marks'
import type { PlayedBoard } from '@/lib/report/blunder-report'
import { drawnReply } from '@/lib/report/sheet'
import MoveArrow, { SEEN, TONE } from './MoveArrow'

export type Phase = 'before' | 'arrow' | 'yours' | 'rest'

export default function Position({ board, phase, lost }: { board: PlayedBoard; phase: Phase; lost: string | null }) {
  const moved = phase === 'yours' || phase === 'rest'
  const reply = phase === 'rest' ? drawnReply(board) : null
  const [x, y] = lost ? cornerOf(lost, board.orientation) : [0, 0]
  return (
    <>
      <ChessBoard fen={moved ? board.after ?? board.fen : board.fen} orientation={board.orientation} size="100%" viewOnly pace={380} />
      {lost && phase === 'rest' && (
        <svg className="stage-marks" data-under="" data-rank={x === 0 ? lost[1] : undefined} viewBox="0 0 8 8" aria-hidden="true"><rect x={x} y={y} width={1} height={1} fill={TONE.yours} fillOpacity={SEEN} shapeRendering="crispEdges" /></svg>
      )}
      <svg className="stage-marks" viewBox="0 0 8 8" aria-hidden="true">
        {phase !== 'before' && <MoveArrow from={board.from} to={board.to} side={board.orientation} tone="yours" />}
        {reply && <MoveArrow from={reply.from} to={reply.to} side={board.orientation} tone="theirs" />}
      </svg>
    </>
  )
}
