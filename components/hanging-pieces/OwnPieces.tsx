'use client'

import { forwardRef } from 'react'
import { nameOn, yours } from './boards'
import s from './hanging.module.css'

const at = (square: string) => [square.charCodeAt(0) - 97, 8 - Number(square[1])] as const
const WAYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function nearest(from: string, [dx, dy]: readonly [number, number], squares: string[]): string | undefined {
  const [x, y] = at(from)
  const far = (to: string) => {
    const [u, v] = at(to), ahead = (u - x) * dx + (v - y) * dy, aside = Math.abs((u - x) * dy) + Math.abs((v - y) * dx)
    return ahead > 0 ? ahead + aside * 3 : Infinity
  }
  return squares.filter(q => far(q) < Infinity).sort((a, b) => far(a) - far(b))[0]
}

const OwnPieces = forwardRef<HTMLDivElement, { fen: string; onPress: (square: string) => void }>(function OwnPieces({ fen, onPress }, ref) {
  const men = yours(fen).filter(m => m.type !== 'k')
  const go = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const way = WAYS[e.key], on = (e.target as HTMLElement).dataset.square
    if (!way) return
    e.preventDefault()
    const to = on ? nearest(on, way, men.map(m => m.square)) : men[0]?.square
    e.currentTarget.querySelector<HTMLElement>(`[data-square='${to}']`)?.focus()
  }
  return (
    <div ref={ref} className={s.own} role="group" aria-label="Your pieces" tabIndex={-1} onKeyDown={go}>
      {men.map(({ square }) => {
        const [x, y] = at(square)
        return <button key={square} type="button" data-square={square} aria-label={`Your ${nameOn(fen, square)} on ${square}`} style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} onClick={() => onPress(square)} />
      })}
    </div>
  )
})
export default OwnPieces
