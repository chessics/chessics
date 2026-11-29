import type { Color } from '@/lib/supabase/types'
import {
  capturedList,
  capturedPiecesAtPly,
  capturedSentence,
  materialBalanceReceipt,
  type CapturedPieceType,
  type MaterialMove,
  type PieceCounts,
} from '@/lib/review/material'
import './CapturedTrays.css'

const PIECE_GLYPH: Record<CapturedPieceType, string> = {
  q: '\u265B\uFE0E',
  r: '\u265C\uFE0E',
  b: '\u265D\uFE0E',
  n: '\u265E\uFE0E',
  p: '\u265F\uFE0E',
}

export interface CapturedTraysProps {
  moves: readonly MaterialMove[]
  ply: number
  userColor: Color | null
}

function TrayRow({
  side,
  label,
  who,
  capturedSide,
  counts,
}: {
  side: 'user' | 'opponent'
  label: string
  who: 'You' | 'Opponent'
  capturedSide: Color
  counts: PieceCounts
}) {
  const pieces = capturedList(counts)
  const sentence = capturedSentence(who, counts)

  return (
    <div className="captured-tray" data-side={side}>
      <span className="captured-tray-label">{label}</span>
      <span className="sr-only">{sentence}</span>
      <span className="captured-tray-pieces" aria-hidden="true">
        {pieces.length === 0 ? (
          <span className="captured-tray-none">None</span>
        ) : (
          pieces.map((piece, idx) => (
            <span
              key={`${piece}-${idx}`}
              className="captured-tray-piece"
              data-piece={piece}
              data-captured-side={capturedSide}
            >
              {PIECE_GLYPH[piece]}
            </span>
          ))
        )}
      </span>
    </div>
  )
}

export default function CapturedTrays({ moves, ply, userColor }: CapturedTraysProps) {
  if (userColor !== 'white' && userColor !== 'black') return null
  const snap = capturedPiecesAtPly(moves, ply)
  if (!snap) return null

  const opponentColor: Color = userColor === 'white' ? 'black' : 'white'
  const diffForUser = snap.material[userColor] - snap.material[opponentColor]
  const nothingTaken =
    capturedList(snap.capturedBy[userColor]).length === 0 &&
    capturedList(snap.capturedBy[opponentColor]).length === 0

  return (
    <section
      className="captured-trays"
      data-testid="captured-trays"
      data-empty={nothingTaken ? '' : undefined}
      aria-label="Captured pieces"
    >
      {nothingTaken && <p className="captured-trays-empty" aria-hidden="true">Nothing captured yet.</p>}
      <div className="captured-trays-rows">
        <TrayRow
          side="user"
          label="Your captures"
          who="You"
          capturedSide={opponentColor}
          counts={snap.capturedBy[userColor]}
        />
        <TrayRow
          side="opponent"
          label="Opponent captures"
          who="Opponent"
          capturedSide={userColor}
          counts={snap.capturedBy[opponentColor]}
        />
      </div>
      <details className="captured-trays-door">
        <summary>Material balance</summary>
        <p className="captured-trays-receipt">{materialBalanceReceipt(diffForUser)}</p>
      </details>
    </section>
  )
}
