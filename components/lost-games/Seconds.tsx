'use client'

import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import s from './lost-games.module.css'

const FILL_MS = 1600
export default function Seconds({ times }: { times: ReadonlyArray<{ name: string; seconds: number; red?: boolean }> }) {
  const root = useRef<HTMLDListElement>(null)
  const [at, setAt] = useState(Infinity)
  const longest = Math.max(...times.map((t) => t.seconds))

  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return
      io.disconnect()
      let from: number | null = null
      const tick = (t: number) => { from ??= t; const now = ((t - from) / FILL_MS) * longest; setAt(now >= longest ? Infinity : now); if (now < longest) raf = requestAnimationFrame(tick) }
      raf = requestAnimationFrame(tick)
    }, { threshold: 1 })
    io.observe(root.current!)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [longest])

  return (
    <dl ref={root} className={s.seconds}>
      {times.map(({ name, seconds, red }) => (
        <div key={name} data-red={red ? '' : undefined} style={{ '--share': seconds / longest, '--full': Math.min(1, at / seconds) } as React.CSSProperties}>
          <dt>{name}</dt>
          <dd>{seconds} seconds</dd>
        </div>
      ))}
    </dl>
  )
}
