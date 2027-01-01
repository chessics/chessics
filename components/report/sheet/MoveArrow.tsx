'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { GRAPHITE, outline, RED, SEEN } from '@/lib/board/arrows'
import { cornerOf } from '@/lib/board/marks'
import { prefersReducedMotion } from '@/lib/motion'

type Side = 'white' | 'black'

export { SEEN }
export const TONE = { yours: RED, theirs: GRAPHITE,  mine: GRAPHITE } as const
export const GROW_MS = 360

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
const points = (from: string, to: string, side: Side, t = 1) => outline(from, to, side, { t }).map((p) => p.map((n) => n.toFixed(3)).join(',')).join(' ')

export default function MoveArrow({ from, to, side, tone, still = false }: { from: string; to: string; side: Side; tone: keyof typeof TONE; still?: boolean }) {
  const el = useRef<SVGPolygonElement>(null)
  useIsoLayoutEffect(() => {
    if (still || prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') return
    let frame = 0
    let start = 0
    const draw = (now: number) => {
      start ||= now
      const t = Math.min(1, (now - start) / GROW_MS)
      el.current?.setAttribute('points', points(from, to, side, 1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    el.current?.setAttribute('points', points(from, to, side, 0))
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); el.current?.setAttribute('points', points(from, to, side)) }
  }, [from, to, side, still])
  return <polygon ref={el} data-tone={tone} points={points(from, to, side)} fill={TONE[tone]} fillOpacity={SEEN} />
}

export function paintArrow(ctx: CanvasRenderingContext2D, square: number, from: string, to: string, side: Side, tone: keyof typeof TONE) {
  ctx.save()
  ctx.scale(square, square)
  ctx.beginPath()
  outline(from, to, side).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.globalAlpha = SEEN
  ctx.fillStyle = TONE[tone]
  ctx.fill()
  ctx.restore()
}

export function paintSquare(ctx: CanvasRenderingContext2D, square: number, at: string, side: Side) {
  const [x, y] = cornerOf(at, side)
  ctx.save()
  ctx.globalAlpha = SEEN
  ctx.fillStyle = TONE.yours
  ctx.fillRect(x * square, y * square, square, square)
  ctx.restore()
}
