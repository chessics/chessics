import { useState } from 'react'
import dynamic from 'next/dynamic'
import StillBoard from '@/components/board/StillBoard'
import type { BoardShape } from '../ChessBoard'
import { evalToWhitePercent } from '@/lib/review/eval-words'
import type { Color } from '@/lib/supabase/types'
import Badge, { type BadgeKind } from './Badge'

const ChessBoard = dynamic(() => import('../ChessBoard'), { ssr: false })

function place(square: string, orientation: Color) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return orientation === 'white' ? { col: file, row: 7 - rank } : { col: 7 - file, row: rank }
}

export default function StudyBoard({ fen, orientation, lastMove, shapes, badge, thread = false, theirs = false, stamped, played = false, held = false, cp, words }: {
  fen: string
  orientation: Color
  lastMove: [string, string] | null
  shapes: BoardShape[]
  badge: BadgeKind | null
  thread?: boolean
  theirs?: boolean
  stamped: boolean
  played?: boolean
  held?: boolean
  cp: number | null
  words: string | null
}) {
  const [ready, setReady] = useState(false)
  const at = badge && lastMove ? place(lastMove[1], orientation) : null
  const white = Math.round(evalToWhitePercent(cp) * 1000) / 100_000
  return (
    <div className="study-board" data-tone={held ? 'held' : theirs ? undefined : badge ?? undefined} data-play={played || undefined}>
      <div className="study-eval" role="img" aria-label={words ?? 'No evaluation'} title={words ?? undefined} hidden={words === null}>
        <span style={{ transform: `scaleY(${white})`, transformOrigin: orientation === 'white' ? 'bottom' : 'top' }} />
      </div>
      <div className="study-squares board-placeholder">
        {!ready && <StillBoard fen={fen} orientation={orientation} lastMove={lastMove} />}
        <ChessBoard onReady={() => setReady(true)} fen={fen} orientation={orientation} lastMove={lastMove} shapes={shapes} size="100%" sounds />
        {at && badge && (
          <div className="study-stamp" style={{ left: `${(at.col + 1) * 12.5}%`, top: `${at.row * 12.5}%` }} data-edge={at.col === 7 || undefined}>
            <Badge key={fen} kind={badge} thread={thread} className={[stamped && 'badge-land', theirs && 'badge-theirs'].filter(Boolean).join(' ')} />
          </div>
        )}
      </div>
    </div>
  )
}
