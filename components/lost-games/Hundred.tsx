'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import type { Field } from './field'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import { cornersOf, kingOf, LAST_MOVE, lostBy, moveAt, placeOf, readGame, redGame, seenAt, SMALL, under, unpack, WIDE, type Packed } from './games'
import { toForm } from './toForm'
import s from './hundred.module.css'

export interface Rating { name: string; losses: number; blunderMove: number; hundred: string; onBlunder: string; onSmaller: string }

const PHONE = '(max-width: 960px), (max-aspect-ratio: 1/1)'
const HOLD_MS = 1500, BACK_MS = 900, REST_MS = 350
const counts = (s: string) => s.split(' ').map(Number)

function canShow() {
  if ((navigator.hardwareConcurrency ?? 2) < 4 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

interface Props { ratings: readonly Rating[]; band: number; setBand: (i: number) => void; games?: ReadonlyArray<Packed | null>; game: Packed; ready: boolean; king: number; onKing: (i: number, board: HTMLElement | null) => void }

export default function Hundred({ ratings, band, setBand, games: real, game, ready, king, onKing }: Props) {
  const root = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<Field | null>(null)
  const [state, setState] = useState<'waiting' | 'ready' | 'flat'>('waiting')
  const [seen, setSeen] = useState(true)
  const [move, setMove] = useState(LAST_MOVE)
  const [playing, setPlaying] = useState(false)
  const touched = useRef(false)
  const [pointing, setPointing] = useState(false)
  const [last, setLast] = useState<{ n: number; band: number; king: number } | null>(null)
  const small = useRef<HTMLSpanElement>(null)
  const rating = ratings[band]!
  const games = useMemo(() => unpack(rating.hundred), [rating])
  const bars = useMemo(() => {
    const top = Math.max(...ratings.flatMap((r) => { const o = counts(r.onSmaller); return counts(r.onBlunder).map((n, i) => n + o[i]!) }))
    return ratings.map((r) => { const o = counts(r.onSmaller); return counts(r.onBlunder).map((n, i) => [n / top, (n + o[i]!) / top] as const) })
  }, [ratings])
  const { lost, blunders } = lostBy(games, move)
  const done = move >= LAST_MOVE
  const redOf = (i: number | null) => {
    if (i === null || games[i]?.kind !== 'b' || games[i]!.move > move) return -1
    const n = redGame(games, i)
    return real?.[n] ? n : -1
  }
  const choose = (n: number) => { if (n < 0) return; touched.current = true; setPlaying(false); setMove(LAST_MOVE); setLast(null); onKing(n, small.current) }
  const pointed = (e: React.PointerEvent | React.MouseEvent) => { const b = canvas.current!.getBoundingClientRect(); return field.current?.pick((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height) ?? null }
  const nearest = (e: React.MouseEvent) => {
    const hit = redOf(pointed(e)), b = canvas.current!.getBoundingClientRect()
    if (hit >= 0) return hit
    const view = window.matchMedia(PHONE).matches ? SMALL : WIDE
    let best = -1, least = e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === 'touch' ? 40 : 24
    for (let i = 0; i < games.length; i++) {
      const n = redOf(i)
      if (n < 0) continue
      const at = seenAt(view, ...placeOf(i), .3), d = Math.hypot(at.x * b.width - (e.clientX - b.left), at.y * b.height - (e.clientY - b.top))
      if (d < least) { least = d; best = n }
    }
    return best
  }
  const held = last && last.band === band && last.king === king && real?.[last.n] ? last.n : king
  const one = held === king ? game : real![held]!, shown = readGame(one), at = kingOf(games, held)
  const stands = kingOf(games, king), hang = [under(WIDE, stands), under(SMALL, stands)] as const
  const latest = useRef({ games, move })
  latest.current = { games, move }

  useEffect(() => {
    const el = canvas.current!
    if (!canShow()) { setState('flat'); return }
    let gone = false
    let watch: ResizeObserver | null = null
    const light = window.matchMedia('(pointer: coarse)').matches
    import('./field').then((m) => m.createField(el, { light, onLost: () => setState('flat') })).then((made) => {
      if (gone) return made.dispose()
      field.current = made
      const fit = () => {
        if (!el.clientWidth || !el.clientHeight) return
        made.frame(window.matchMedia(PHONE).matches ? SMALL : WIDE)
        made.resize(el.clientWidth, el.clientHeight, Math.min(window.devicePixelRatio || 1, 2, 2400 / el.clientWidth))
      }
      fit()
      watch = new ResizeObserver(fit)
      watch.observe(el)
      made.show(latest.current.games, latest.current.move, true)
      setState('ready')
    }).catch(() => { if (!gone) setState('flat') })
    return () => { gone = true; watch?.disconnect(); field.current?.dispose(); field.current = null }
  }, [])

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { setSeen(e!.isIntersecting); field.current?.watch(e!.isIntersecting) })
    io.observe(root.current!)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (state === 'waiting' || !seen || prefersReducedMotion()) return
    const t = setTimeout(() => { if (!touched.current) { touched.current = true; setPlaying(true) } }, HOLD_MS)
    return () => clearTimeout(t)
  }, [state, seen])

  useEffect(() => { field.current?.show(games, move, prefersReducedMotion()) }, [games, move, state])

  useEffect(() => {
    if (!playing || !seen) return
    let raf = 0
    let from: number | null = null
    const again = latest.current.move >= LAST_MOVE, start = again ? 1 : latest.current.move
    const tick = (t: number) => {
      from ??= t + (again ? BACK_MS + REST_MS : 0)
      if (t < from) {
        const back = Math.min(1, 1 - (from - REST_MS - t) / BACK_MS)
        setMove(Math.round(1 + (LAST_MOVE - 1) * (1 - back * back * (3 - 2 * back))))
        raf = requestAnimationFrame(tick)
        return
      }
      const at = Math.min(LAST_MOVE, moveAt(start, (t - from) / 1000))
      setMove(at)
      if (at >= LAST_MOVE) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, seen])

  return (
    <section ref={root} className={s.first} data-state={state} aria-labelledby="lost-title">
      <div className={s.words}>
        <h1 id="lost-title">Most chess games are lost on one blunder</h1>
        <p>The 100 kings stand for {rating.losses.toLocaleString('en-US')} lost games on Lichess.</p>
        <a href="#your-games" className={s.yours} onClick={toForm}>Check your own games</a>
      </div>
      <div className={s.picture}>
        <picture>
          <source media={PHONE} srcSet="/study/kings-phone.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
          <img src="/study/kings-1100.webp" srcSet="/study/kings-1100.webp 1100w, /study/kings-2200.webp 2200w" sizes="min(76vw, 168vh - 420px)" alt="" fetchPriority="high" draggable={false} />
        </picture>
        <canvas ref={canvas} aria-hidden="true" data-on={pointing || undefined}
          onPointerMove={(e) => { if (e.pointerType !== 'mouse' || playing) return; const n = redOf(pointed(e)); setPointing(n >= 0); if (n >= 0 && n !== held) setLast({ n, band, king }) }}
          onPointerLeave={() => setPointing(false)} onClick={(e) => choose(nearest(e))} />
        {state === 'flat' && (
          <div className={s.flat} aria-hidden="true">
            {games.map((g, i) => (
              <span key={i} data-down={g.move <= move || undefined} data-red={(g.kind === 'b' && g.move <= move) || undefined} onClick={() => choose(redOf(i))}>
                <i />
              </span>
            ))}
          </div>
        )}
        <div className={s.held} data-on={(ready && done) || undefined} data-left={Number(hang[1].x) < .45 || undefined} style={{ '--x': hang[0].x, '--y': hang[0].y, '--sx': hang[1].x, '--sy': hang[1].y } as React.CSSProperties}>
          {state !== 'flat' && [WIDE, SMALL].map((view, k) => <Outline key={k} view={view} king={at} />)}
          <button type="button" onClick={() => choose(held)} aria-label={`See how ${shown.blunderName} lost a game`}>
            <b>{shown.blunderName}<br />lost this game</b>
            <em>See how</em>
            <span ref={small}><StaticBoard fen={shown.fen} orientation={shown.winner} arrows={[{ from: shown.blunder.slice(0, 2), to: shown.blunder.slice(2, 4), kind: 'played' }]} heavy /></span>
          </button>
        </div>
      </div>
      <div className={s.counts}>
        <label className={s.select}>Lichess rating<select value={band} onChange={(e) => { touched.current = true; setBand(Number(e.target.value)) }}>{ratings.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}</select></label>
        <ul className={s.tally}>
          <li><b>{blunders}</b><span><i data-red="" />of 100 lost on one blunder</span></li>
          <li><b>{lost - blunders}</b><span><i />on smaller mistakes</span></li>
          <li><b>{100 - lost}</b><span><i data-up="" />{done ? 'never behind' : 'still standing'}</span></li>
        </ul>
      </div>
      <div className={s.controls}>
        <button type="button" className={s.play} onClick={() => { touched.current = true; setPlaying((p) => !p) }} aria-label={playing ? 'Pause' : 'Play'}>
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">{playing ? <path d="M4 3h4v14H4zM12 3h4v14h-4z" /> : <path d="M5 2.5v15L17.5 10z" />}</svg>
        </button>
        <div className={s.chart} data-done={done || undefined} style={{ '--at': (move - 1) / (LAST_MOVE - 1) } as React.CSSProperties}>
          <div className={s.bars} aria-hidden="true">{bars[band]!.map(([red, all], i) => <i key={i} data-past={i < move || undefined} style={{ '--red': red, '--all': all } as React.CSSProperties} />)}</div>
          <input type="range" min={1} max={LAST_MOVE} value={move} onChange={(e) => { touched.current = true; setPlaying(false); setMove(Number(e.target.value)) }} aria-label="Move of the game" aria-valuetext={`Move ${move}: ${lost} of 100 games lost for good, ${blunders} on one blunder`} />
          <p className={s.half} style={{ '--m': (rating.blunderMove - .5) / LAST_MOVE } as React.CSSProperties}>Half <span>of the blunders </span>by move {rating.blunderMove}</p>
          <b className={s.flag} data-on={!done || undefined} aria-hidden="true">Move {move}</b>
          <div className={s.axis} aria-hidden="true">{[10, 20, 30, 40, 50, 60, 70].map((m) => <span key={m} style={{ '--m': (m - .5) / LAST_MOVE } as React.CSSProperties}>{m === 10 ? 'Move 10' : m === 20 ? <><i>Move </i>20</> : m}</span>)}</div>
        </div>
      </div>
    </section>
  )
}

function Outline({ view, king }: { view: typeof WIDE; king: number }) {
  const W = 1000, H = W / view.aspect
  return (
    <svg className={view === WIDE ? s.wide : s.small} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polygon points={cornersOf(view, king).map((c) => `${(c.x * W).toFixed(1)},${(c.y * H).toFixed(1)}`).join(' ')} />
    </svg>
  )
}
