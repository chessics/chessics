'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import pins from './pins.json'
import { filmTo, FIRST_PACE, HELD, HURRY, NAMED_AT, nextMove, PACE, REPORT, SAYS_AT, SCENES, STILLS, type Showing } from './scenes'
import s from './simul.module.css'

export const PHONE = '(max-aspect-ratio: 1/1)'
const LOW = '(min-aspect-ratio: 1001/1000) and (max-width: 999px), (min-aspect-ratio: 1001/1000) and (max-height: 559px)'
const STILL = '(prefers-reduced-motion: reduce)'
const wide = (name: string) => `/simul/${name}-1440.webp 1440w, /simul/${name}-2560.webp 2560w`
const LAST_PICTURE = new Set(STILLS.filter((name): name is NonNullable<typeof name> => name !== null))

function Still({ name, on, first }: { name: string; on: boolean; first?: boolean }) {
  return (
    <picture>
      {first && <source media={`${PHONE} and ${STILL}`} srcSet="/simul/hall-phone.webp" />}
      {first && <source media={STILL} srcSet={wide('hall')} sizes="100vw" />}
      <source media={PHONE} srcSet={`/simul/${first ? 'hall-phone-start' : `${name}-phone`}.webp`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
      <img src={`/simul/${name}-1440.webp`} srcSet={wide(name) + (first ? '' : `, /simul/${name}-3840.webp 3840w`)} sizes="100vw" alt="" data-on={on || undefined} draggable={false}
        fetchPriority={first ? 'high' : undefined} loading={first ? undefined : 'lazy'} decoding="async" />
    </picture>
  )
}

const LINE = REPORT - 1

interface Mark { game: string; label: string; piece: string; href: string }

export default function Simul({ marks, count, words, report, children }: { marks: Mark[]; count: string; words: ReactNode[]; report: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const films = useRef<Record<string, HTMLVideoElement | null>>({})
  const [small, setSmall] = useState<boolean | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [light, setLight] = useState(false)
  const [show, setShow] = useState<Showing>({ at: 0, film: null, done: false })
  const [said, setSaid] = useState(-1)
  const [named, setNamed] = useState(0)
  const [moved, setMoved] = useState(false)
  const [turned, setTurned] = useState(false)
  const [slow, setSlow] = useState(false)
  const last = useRef(REPORT)
  const now = useRef(show), want = useRef(0)
  now.current = show

  const go = useCallback(() => {
    const next = nextMove(now.current, want.current, (name) => (films.current[name]?.readyState ?? 0) >= 4)
    const flying = now.current.film && films.current[now.current.film]
    if (next === now.current) { if (flying && want.current !== next.at) flying.playbackRate = HURRY; return }
    const film = next.film && films.current[next.film]
    if (film) {
      film.currentTime = 0
      film.playbackRate = want.current === next.at ? PACE : HURRY
      film.play().catch(() => setShow({ ...next, film: null }))
    }
    now.current = next
    setShow(next)
  }, [])

  useEffect(() => {
    const line = (navigator as Navigator & { connection?: { saveData?: boolean; downlink?: number } }).connection
    if (prefersReducedMotion() || line?.saveData || window.scrollY > window.innerHeight / 2) { setLoaded(true); return setShow((x) => ({ ...x, done: true })) }
    if (window.matchMedia(LOW).matches) last.current = REPORT - 1
    setSlow((line?.downlink ?? 10) < 8)
    setLight((line?.downlink ?? 10) < 8 || window.innerWidth * window.devicePixelRatio <= 1600)
    setSmall(window.matchMedia(PHONE).matches)
    const rest = window.setTimeout(() => setLoaded(true), 6000)
    return () => window.clearTimeout(rest)
  }, [])
  useEffect(() => {
    if (small === null) return
    const film = films.current[SCENES[0]]
    if (film) film.playbackRate = FIRST_PACE
    film?.play()?.then(() => setShow((x) => (x.at === 0 && !x.done ? { ...x, film: SCENES[0] } : x))).catch(() => setShow((x) => ({ ...x, done: true })))
    const late = window.setTimeout(() => { if (!film?.currentTime) setShow((x) => ({ ...x, done: true })) }, 6000)
    return () => window.clearTimeout(late)
  }, [small])

  useEffect(() => {
    const steps = Array.from(root.current!.querySelectorAll<HTMLElement>('[data-step]')), small = window.matchMedia(PHONE).matches, line = small ? .5 : .48
    let y = window.scrollY, raf = 0
    const look = () => {
      raf = 0
      if (window.scrollY > 2) setMoved(true)
      if (window.scrollY < y - 2) setTurned(true)
      y = window.scrollY
      const at = steps.reduce((n, el, i) => (i && el.offsetParent && el.getBoundingClientRect().top <= window.innerHeight * (small && i === 1 ? .64 : line) ? i : n), 0)
      if (at !== want.current) { want.current = at; go() }
    }
    const scrolled = () => { raf ||= requestAnimationFrame(look) }
    const rolled = () => { if (now.current.at > 0 && document.activeElement?.closest(`.${s.first}`)) (document.activeElement as HTMLElement).blur() }
    look()
    window.addEventListener('scroll', scrolled, { passive: true })
    window.addEventListener('resize', scrolled)
    window.addEventListener('wheel', rolled, { passive: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', scrolled); window.removeEventListener('resize', scrolled); window.removeEventListener('wheel', rolled) }
  }, [go])

  useEffect(() => {
    const film = show.film && films.current[show.film]
    if (!film) { setSaid(show.at > 0 || show.done ? show.at : -1); go(); return }
    const back = show.film!.endsWith('-back')
    let raf = 0
    const look = () => {
      const left = film.duration - film.currentTime
      if (back ? left < HELD : film.currentTime >= SAYS_AT[show.at]!) setSaid(show.at)
      if (show.film === SCENES[0]) setNamed(NAMED_AT.reduce<number>((n, at) => (at <= film.currentTime ? Math.max(n, at) : n), 0))
      if (left < HELD && want.current !== show.at && show.done) { now.current = { ...show, film: null }; go() }
      else raf = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(raf)
  }, [show, go])

  const whole = ({ currentTarget: f }: { currentTarget: HTMLVideoElement }) => { if (f.buffered.length && f.buffered.end(f.buffered.length - 1) > f.duration - .1) setLoaded(true) }
  const ended = (name: string) => setShow((x) => (x.film === name ? { at: x.at, film: null, done: true } : x))
  const atStart = show.at === 0 && !show.done
  const resting = (show.at === 0 || (show.at === LINE && said === LINE)) && show.done && show.film === null
  const wanted = small === null ? [] : [
    ...SCENES.filter((name, i) => i === 0 || ((show.done || loaded) && i <= Math.min(last.current, show.at + (moved && !slow ? 2 : 1)))),
    ...(turned ? [show.at - 1, show.at - 2].filter((i) => i >= 0).map((i) => filmTo(i, true)) : []),
    ...(show.film?.endsWith('-back') ? [show.film] : []),
  ]

  return (
    <div ref={root} className={s.simul} data-scene={show.at} data-done={show.done || undefined} data-named={(atStart && named > 0) || undefined} data-back={show.film?.endsWith('-back') || undefined} data-still={show.film === null || undefined}>
      <div className={s.stage}>
        <div className={s.pic} role="img" aria-label="Ten chess boards in a dark hall, one lamp over each, all ten games being played at once. Six lamps go out. Four stay lit, each with one square lit red.">
          <Still name="hall-start" on={atStart} first />
          {(loaded || moved || show.done) && Array.from(LAST_PICTURE, (name) => <Still key={name} name={name} on={STILLS[show.at] === name && !atStart} />)}
          {Array.from(new Set(wanted), (name) => (
            <video key={name} ref={(el) => { films.current[name] = el }} src={`/simul/${name}${small ? '-phone' : light && name === SCENES[0] ? '-light' : ''}.mp4`} data-film={name} data-on={show.film === name || undefined} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} onProgress={name === SCENES[0] ? whole : undefined} onSuspend={name === SCENES[0] ? whole : undefined} onEnded={() => ended(name)} onError={() => ended(name)} />
          ))}
        </div>
        <div className={s.shade} />
        <div className={s.pins} data-on={resting || (atStart && named > 0) || undefined}>
          {marks.map((m, i) => (
            <a key={m.href} href={m.href} className={s.pin} data-on={resting || (atStart && named >= NAMED_AT[i]!) || undefined} style={{ '--x': pins.wide[i]![0], '--y': pins.wide[i]![1], '--tall-x': pins.phone[i]![0], '--tall-y': pins.phone[i]![1] } as React.CSSProperties}><span>{m.piece}<i> left hanging</i></span></a>
          ))}
        </div>
      </div>
      <div className={s.steps}
        onFocusCapture={(e) => { if (now.current.at > 0 && e.target.closest(`.${s.first}`)) window.scrollTo(0, 0) }}>
        {children}
        {SCENES.slice(1).map((name, i) => <div key={name} id={name} className={i ? s.step : `${s.step} ${s.near}`} data-step="" />)}
      </div>
      <div className={s.over}>
        <div className={s.screen}>
          {words.map((line, i) => <div key={i} className={s.words} data-scene={SCENES[i + 1]} data-on={(show.at === i + 1 && said === i + 1) || undefined}>{line}</div>)}
          <div className={s.count} data-on={(show.at > 0 && show.at <= marks.length) || undefined} data-line={show.at === LINE || undefined}>
            <p>{count}</p>
            <ol>
              {marks.map((m, i) => (
                <li key={m.href} data-on={show.at > i + 1 || (show.at === i + 1 && said >= i + 1) || undefined} data-now={show.at === i + 1 || undefined}><span>{m.game}</span> <span>{m.label}</span></li>
              ))}
            </ol>
          </div>
        </div>
      </div>
      <section className={s.report} data-on={(show.at === REPORT && said === REPORT) || undefined} aria-labelledby="report-title"
        onFocusCapture={() => { if (now.current.at !== REPORT) document.getElementById('report')?.scrollIntoView() }}>
        <span id="report" className={s.here} />
        {report}
      </section>
    </div>
  )
}
