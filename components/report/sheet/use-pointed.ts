import { useEffect, useRef, useState } from 'react'
import type { Slice } from '@/lib/report/blunder-report'

export type Points = (slice: Slice) => {
  onPointerEnter: (e: React.PointerEvent) => void
  onPointerLeave: () => void
  onFocus: (e: React.FocusEvent) => void
  onBlur: () => void
}

export function usePointed(): [Slice | null, Points, () => void] {
  const [over, setOver] = useState<Slice | null>(null)
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(wait.current), [])
  const to = (slice: Slice | null, after: number) => {
    clearTimeout(wait.current)
    if (after === 0) setOver(slice)
    else wait.current = setTimeout(() => setOver(slice), after)
  }
  return [over, (slice) => ({
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') to(slice, over ? 0 : 80) },
    onPointerLeave: () => to(null, 60),
    onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) to(slice, 0) },
    onBlur: () => to(null, 0),
  }), () => to(null, 0)]
}
