import type { PlayedBoard } from '@/lib/report/blunder-report'
import { captionOf } from '@/lib/report/sheet'
import type { Phase } from './Position'

export default function Words({ board, phase, className }: { board: PlayedBoard; phase: Phase; className: string }) {
  const answer = (captionOf(board).answer || (board.reply ? `They played ${board.reply.san}.` : '')).replace(/ on ([a-h][1-8])/g, ' on\u00a0$1')
  return (
    <p className={className}>
      <span data-off={phase === 'before' ? '' : undefined}>You played <b>{board.san}</b>.</span>
      {answer && <span data-off={phase === 'rest' ? undefined : ''}> {answer}</span>}
    </p>
  )
}
