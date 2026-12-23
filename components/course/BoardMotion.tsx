'use client'

import { createElement, type CSSProperties } from 'react'
import 'chessground/assets/chessground.cburnett.css'
import { prefersReducedMotion } from '@/lib/motion'

type Side = 'white' | 'black'

export function cellOf(square: string, side: Side): [number, number] {
  const f = square.charCodeAt(0) - 97
  const r = Number(square[1]) - 1
  return side === 'white' ? [f, 7 - r] : [7 - f, r]
}

const SQUARES = Array.from({ length: 64 }, (_, i) => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`)

export function Veil({ lit, side, on }: { lit: readonly string[]; side: Side; on: boolean }) {
  const [cx, cy] = cellOf(lit[0], side)
  return (
    <div className={`ls-veil${on ? ' is-on' : ''}`} aria-hidden="true">
      {SQUARES.map(sq => {
        const [x, y] = cellOf(sq, side)
        return (
          <i
            key={sq}
            className={lit.includes(sq) ? 'is-lit' : undefined}
            style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%`, ['--far' as string]: Math.max(Math.abs(x - cx), Math.abs(y - cy)) } as CSSProperties}
          />
        )
      })}
    </div>
  )
}

export function Target({ square, side }: { square: string; side: Side }) {
  const [x, y] = cellOf(square, side)
  return <i className="ls-target" aria-hidden="true" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} />
}

export function Hand({ role, color, from, to, side, down }: { role: string; color: Side; from: string; to: string; side: Side; down: boolean }) {
  const [x, y] = cellOf(to, side)
  const [fx, fy] = cellOf(from, side)
  return (
    <div className="ls-hand cg-wrap" aria-hidden="true" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
      <i className={down ? 'is-down' : undefined} />
      <div className={down ? 'is-down' : undefined} style={{ ['--dx' as string]: `${(fx - x) * 100}%`, ['--dy' as string]: `${(fy - y) * 100}%` } as CSSProperties}>
        {createElement('piece', { className: `${role} ${color}` })}
      </div>
    </div>
  )
}

export function PickPieces({ pieces, side, off, onPick }: { pieces: ReadonlyArray<{ square: string; name: string }>; side: Side; off: readonly string[]; onPick: (square: string) => void }) {
  return (
    <div className="ls-pick" role="group" aria-label="Their pieces">
      {pieces.map(({ square, name }) => {
        const [x, y] = cellOf(square, side)
        return (
          <button
            key={square}
            type="button"
            aria-label={`${name} on ${square}`}
            aria-disabled={off.includes(square) || undefined}
            style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}
            onClick={() => !off.includes(square) && onPick(square)}
          />
        )
      })}
    </div>
  )
}

const TURN_MS = 560
const HOLD_MS = 320
const TURN_STEPS = 18

export function turnedAt(x: number, y: number, t: number): { x: number; y: number; scale: number } {
  const a = Math.PI * (1 - t)
  const scale = 1 / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)))
  return { x: (x * Math.cos(a) - y * Math.sin(a)) * scale, y: (x * Math.sin(a) + y * Math.cos(a)) * scale, scale }
}

export function turnPieces(root: HTMLElement): boolean {
  const board = root.querySelector<HTMLElement>('cg-board')
  const pieces = Array.from(board?.querySelectorAll<HTMLElement>('piece:not(.ghost)') ?? [])
  if (!board || !pieces.length) return false
  if (prefersReducedMotion() || typeof board.animate !== 'function') return true
  const size = board.clientWidth
  const half = size / 2
  const cell = size / 8
  const swing = (el: HTMLElement, left: number, top: number, from: { left: number; top: number }) =>
    el.animate(
      Array.from({ length: TURN_STEPS + 1 }, (_, i) => {
        const p = turnedAt(left + cell / 2 - half, top + cell / 2 - half, i / TURN_STEPS)
        return { transform: `translate(${p.x + half - cell / 2 - from.left}px, ${p.y + half - cell / 2 - from.top}px) scale(${p.scale})` }
      }),
      { duration: TURN_MS, delay: HOLD_MS, fill: 'backwards', easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }
    )
  for (const piece of pieces) {
    const at = piece.style.transform.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/)
    if (at) swing(piece, Number(at[1]), Number(at[2]), { left: 0, top: 0 })
  }
  const frame = root.querySelector<HTMLElement>('.ls-target')
  if (frame) {
    const place = { left: (parseFloat(frame.style.left) / 100) * size, top: (parseFloat(frame.style.top) / 100) * size }
    frame.style.animation = 'none'
    swing(frame, place.left, place.top, place)
  }
  return true
}
