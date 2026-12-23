'use client'

import { useEffect, useRef, useState } from 'react'

export default function SlidingTabs<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const [rule, setRule] = useState<{ x: number; w: number } | null>(null)
  useEffect(() => {
    const measure = () => {
      const on = root.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (on) setRule((was) => (was?.x === on.offsetLeft && was.w === on.offsetWidth ? was : { x: on.offsetLeft, w: on.offsetWidth }))
    }
    measure()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (root.current) watch?.observe(root.current)
    return () => watch?.disconnect()
  }, [value])

  return (
    <div ref={root} role="group" aria-label={label} className="lib-tabs" data-ruled={rule ? '' : undefined}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={value === o.value} className="games-filter">
          {o.label}
        </button>
      ))}
      {rule && <span aria-hidden="true" className="lib-tabs-rule" style={{ transform: `translateX(${rule.x}px) scaleX(${rule.w})` }} />}
    </div>
  )
}
