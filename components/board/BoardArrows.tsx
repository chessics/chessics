'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { arrowPoints, brushOf, sharesSquare, type ArrowShape } from '@/lib/board/arrows'
import { cornerOf } from '@/lib/board/marks'
import { arrivals, drawArrows, type ArrowEntrance } from '@/lib/board/arrow-motion'

export interface BoardShape extends ArrowShape {
  enter?: ArrowEntrance
  wait?: number
}

type Side = 'white' | 'black'
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
const RING = 1 / 16

export default function BoardArrows({ shapes, orientation, grow }: { shapes: readonly BoardShape[]; orientation: Side; grow?: number }) {
  const root = useRef<SVGSVGElement>(null)
  const seen = useRef<Set<string>>(new Set())
  const stops = useRef<Array<() => void>>([])
  const times = new Map<string, number>()
  const keyed = shapes.map(shape => {
    const name = `${orientation[0]}-${shape.orig}-${shape.dest ?? ''}-${shape.brush.replace('_chosen', '')}`
    const n = times.get(name) ?? 0
    times.set(name, n + 1)
    return { shape, key: n ? `${name}-${n}` : name }
  })

  useIsoLayoutEffect(() => {
    const before = seen.current
    seen.current = new Set(keyed.map(k => k.key))
    const added = keyed.flatMap(({ shape, key }) => {
      const group = before.has(key) ? null : root.current?.querySelector<SVGGElement>(`[data-key="${key}"]`)
      return group && shape.dest ? [{ group, shape, shared: sharesSquare(shape, shapes) }] : []
    })
    if (added.length) stops.current.push(drawArrows(arrivals(added, { duration: grow }), orientation))
  })
  useIsoLayoutEffect(() => () => {
    stops.current.forEach(stop => stop())
    stops.current = []
    seen.current = new Set()
  }, [])

  return (
    <svg ref={root} className="board-arrows" viewBox="0 0 8 8" aria-hidden="true">
      {keyed.map(({ shape, key }) => {
        const { color, seen: opacity } = brushOf(shape.brush)
        const [x, y] = cornerOf(shape.orig, orientation)
        return (
          <g key={key} data-key={key} data-brush={shape.brush}>
            {shape.dest
              ? <polygon points={arrowPoints(shape, orientation, 1, sharesSquare(shape, shapes))} fill={color} fillOpacity={opacity} />
              : <circle cx={x + 0.5} cy={y + 0.5} r={0.5 - RING / 2} fill="none" stroke={color} strokeWidth={RING} strokeOpacity={opacity} />}
          </g>
        )
      })}
    </svg>
  )
}
