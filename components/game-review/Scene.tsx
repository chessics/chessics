'use client'

import { useEffect, useRef, useState } from 'react'
import Badge from '@/components/workbench/study/Badge'
import { prefersReducedMotion } from '@/lib/motion'

const PHONE = '(max-width: 760px)'
const STILL = '(prefers-reduced-motion: reduce)'
const CLEAR = 1.1
let played = false

export default function Scene() {
  const video = useRef<HTMLVideoElement>(null)
  const [film, setFilm] = useState<string | null>(null)
  const [on, setOn] = useState(false)
  const [marked, setMarked] = useState(played)
  const [ended] = useState(played)

  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (played || prefersReducedMotion()) { setMarked(true); return }
    if (saving) return
    setFilm(window.matchMedia?.(PHONE).matches ? '/review/kramnik-phone.mp4' : '/review/kramnik.mp4')
  }, [])
  useEffect(() => { if (film) video.current?.play()?.catch(() => {}) }, [film])

  return (
    <div className="gr-scene">
      <picture>
        <source media={ended ? PHONE : `${PHONE} and ${STILL}`} srcSet="/review/kramnik-phone.webp" />
        <source media={ended ? undefined : STILL} srcSet="/review/kramnik-1440.webp 1440w, /review/kramnik-2880.webp 2880w" sizes="100vw" />
        <source media={PHONE} srcSet="/review/kramnik-phone-start.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
        <img src="/review/kramnik-start-1440.webp" srcSet="/review/kramnik-start-1440.webp 1440w, /review/kramnik-start.webp 2560w" sizes="100vw" fetchPriority="high"
          alt="A lamp-lit chess board. Black has just put the queen on e3, a square lit red, and White’s queen can give checkmate on h7." />
      </picture>
      {film && <video ref={video} src={film} data-on={on || undefined} onPlaying={() => { played = true; setOn(true) }} onTimeUpdate={e => { if (e.currentTarget.currentTime > CLEAR) setMarked(true) }} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} />}
      {marked && <Badge kind="blunder" className="gr-scene-mark" />}
    </div>
  )
}
