'use client'

import { useEffect, useRef } from 'react'
import PieceMark, { type PieceLetter } from '@/components/training/PieceMark'
import './promotion.css'

const PIECES: Array<[PieceLetter, string]> = [['q', 'Queen'], ['n', 'Knight'], ['r', 'Rook'], ['b', 'Bishop']]

export default function PromotionPicker({ to, side, orientation, onChoose }: {
  to: string
  side: 'white' | 'black'
  orientation: 'white' | 'black'
  onChoose: (piece: string | null) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { root.current?.querySelector('button')?.focus({ preventScroll: true }) }, [])

  const file = to.charCodeAt(0) - 97
  const column = orientation === 'white' ? file : 7 - file
  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); onChoose(null); return }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    const buttons = Array.from(root.current?.querySelectorAll('button') ?? [])
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Tab') {
      e.preventDefault()
      buttons[(at + (e.shiftKey ? 3 : 1)) % 4]?.focus()
    } else if (step) {
      e.preventDefault()
      buttons[(at + step + 4) % 4]?.focus()
    }
  }
  return (
    <div className="promotion" role="dialog" aria-modal="true" aria-label="Choose the piece the pawn becomes" data-testid="promotion"
      onKeyDown={onKeyDown} onPointerDown={e => { if (e.target === e.currentTarget) onChoose(null) }}>
      <div ref={root} className="promotion-pieces" data-from={side === orientation ? 'top' : 'bottom'} style={{ '--column': column } as React.CSSProperties}>
        {PIECES.map(([piece, name]) => (
          <button key={piece} type="button" aria-label={name} title={name} onClick={() => onChoose(piece)}><PieceMark piece={piece} color={side} /></button>
        ))}
      </div>
    </div>
  )
}
