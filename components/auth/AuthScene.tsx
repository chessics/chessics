'use client'

import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import { endFilmWait } from './film-wait'
import s from './auth.module.css'

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
const PHONE = '(max-width: 640px)'
const KING_DOWN_S = 1.9
const ALT = {
  mate: 'Checkmate: the white king lies on its side beside the black queen.',
  quiet: 'The same game a few moves earlier, a lamp on White’s h-pawn.',
}

export default function AuthScene({ scene }: { scene: 'mate' | 'quiet' }) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [film, setFilm] = useState<{ src: string; poster: string } | null>(null)
  const [playing, setPlaying] = useState(false)
  const [landed, setLanded] = useState(false)

  useBeforePaint(() => {
    if (scene !== 'mate' || !box.current || prefersReducedMotion()) return endFilmWait()
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    const seen = Number(getComputedStyle(box.current).opacity) > 0.1
    endFilmWait()
    if (saving || seen) return
    const name = window.matchMedia?.(PHONE).matches ? 'mate-phone' : 'mate'
    setFilm({ src: `/auth/${name}.mp4`, poster: `/auth/${name}-start.webp` })
    setPlaying(true)
  }, [scene])

  useEffect(() => {
    if (!film) return
    const stop = () => setPlaying(false)
    video.current?.play()?.catch(stop)
    const late = window.setTimeout(() => { if (!video.current?.currentTime) { setFilm(null); stop() } }, 4000)
    const say = window.setTimeout(() => setLanded(true), 5000)
    return () => { window.clearTimeout(late); window.clearTimeout(say) }
  }, [film])

  return (
    <div ref={box} className={s.scene} data-playing={playing || undefined} data-telling={(playing && !landed) || undefined}>
      <picture>
        <source media={PHONE} srcSet={`/auth/${scene}-phone.webp`} />
        {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
        <img src={`/auth/${scene}-1440.webp`} srcSet={`/auth/${scene}-1440.webp 1440w, /auth/${scene}-2880.webp 2880w`} sizes="100vw" alt={ALT[scene]} className={s.still} fetchPriority="high" />
      </picture>
      {film && (
        <video ref={video} className={s.film} src={film.src} poster={film.poster} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= KING_DOWN_S) setLanded(true) }} onEnded={() => setPlaying(false)} onError={() => setPlaying(false)} />
      )}
    </div>
  )
}
