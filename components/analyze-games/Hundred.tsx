'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import { PHONE } from './Simul'
import s from './hundred.module.css'

const wide = (name: string) => `/simul/${name}-1440.webp 1440w, /simul/${name}-2560.webp 2560w`

export default function Hundred({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), film = useRef<HTMLVideoElement>(null)
  const [small, setSmall] = useState<boolean | null>(null)
  const [state, setState] = useState<'still' | 'waiting' | 'playing' | 'done'>('still')

  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (prefersReducedMotion() || saving) return
    const near = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return
      near.disconnect()
      setSmall(window.matchMedia(PHONE).matches)
      setState('waiting')
    }, { rootMargin: '200% 0px' })
    near.observe(root.current!)
    return () => near.disconnect()
  }, [])
  useEffect(() => {
    if (small === null) return
    const seen = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return
      seen.disconnect()
      film.current?.play().then(() => setState('playing')).catch(() => setState('done'))
    }, { rootMargin: '0px 0px -55% 0px' })
    seen.observe(root.current!)
    return () => seen.disconnect()
  }, [small])

  const still = (name: string, on: boolean) => (
    <picture>
      <source media={PHONE} srcSet={`/simul/${name}-phone.webp`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
      <img src={`/simul/${name}-1440.webp`} srcSet={wide(name)} sizes="100vw" alt="" data-on={on || undefined} loading="lazy" decoding="async" draggable={false} />
    </picture>
  )
  return (
    <div ref={root} className={s.hundred}>
      <div className={s.pic} role="img" aria-label="A hundred chess boards in a dark hall, a lamp over each.">
        {still('hundred', state === 'still' || state === 'done' || state === 'playing')}
        {small !== null && still('hall', state === 'waiting')}
        {small !== null && <video ref={film} src={`/simul/hundred${small ? '-phone' : ''}.mp4`} data-on={state === 'playing' || undefined} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} onEnded={() => setState('done')} onError={() => setState('done')} />}
      </div>
      <div className={s.shade} />
      {children}
    </div>
  )
}
