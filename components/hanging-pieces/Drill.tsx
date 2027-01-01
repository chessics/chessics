'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import GuestAnalysis from '@/components/landing/GuestAnalysis'
import { useTable } from '@/components/game-review/useTable'
import { slideMs } from '@/lib/motion'
import { BOARDS, EXAMPLE, FOUND, QUESTIONS, START, ends, following, judge, marked, moved, nameOn, sight, taken, type Run, type Shown } from './boards'
import OwnPieces from './OwnPieces'
import Sight, { Man } from './Sight'
import { shots } from './shots.json'
import type { Shot } from '@/components/game-review/table'
import s from './hanging.module.css'

const PlayBoard = dynamic(() => import('@/components/play/PlayBoard'), { ssr: false })
const PHONE = '(max-width: 860px) and (orientation: portrait)'
const narrow = () => window.matchMedia(PHONE).matches
const shot = () => (narrow() ? shots.phone : shots.wide) as unknown as Shot
const LOOK = { top: '/hanging/top.webp', frame: '/hanging/frame.webp' }
const warmUp = () => { void import('@/components/play/PlayBoard'); void import('chessground') }
const BEAT = 620
const BEFORE = 420
const NOTHING = () => {}

type Phase = 'start' | 'rising' | 'ask' | 'shown' | 'end'
interface Answer extends Shown { right: boolean; verdict: [string, string]; fen: string; plays: boolean; step: number }

export default function Drill({ children }: { children: React.ReactNode }) {
  const [near, setNear] = useState(false)
  const { canvas, table, state, size, boxOf } = useTable(near, LOOK)
  const [late, setLate] = useState(false)
  const flat = state === 'flat' || late
  const [phase, setPhase] = useState<Phase>('start')
  const [acting, setActing] = useState(false)
  const [run, setRun] = useState<Run>(START)
  const [scene, setScene] = useState(0)
  const [turning, setTurning] = useState(false)
  const [shown, setShown] = useState<Answer | null>(null)
  const [firstTime, setFirstTime] = useState(0)
  const still = useRef<HTMLImageElement>(null)
  const square = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const ending = useRef<HTMLHeadingElement>(null)
  const [side, setSide] = useState(0)
  const answeredAt = useRef(0)
  const at = run.queue[run.at]!
  const asked = BOARDS[at]!
  const { fen, before, move } = asked
  const [made, setMade] = useState(false)
  const pieces = useRef<HTMLDivElement>(null)
  const askedAt = useRef(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const later = (ms: number, what: () => void) => { timers.current.push(setTimeout(what, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    if (near) return
    const go = () => { setNear(true); warmUp() }
    let quiet: ReturnType<typeof setTimeout>
    const loaded = () => { quiet = setTimeout(go, 1200) }
    if (document.readyState === 'complete') loaded()
    else window.addEventListener('load', loaded, { once: true })
    const signs = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const
    signs.forEach(n => window.addEventListener(n, go, { once: true, passive: true }))
    return () => { clearTimeout(quiet); window.removeEventListener('load', loaded); signs.forEach(n => window.removeEventListener(n, go)) }
  }, [near])

  useEffect(() => {
    const el = square.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setSide(Math.floor(el.clientWidth / 8) * 8))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const acted = useRef(false)
  useEffect(() => {
    const box = boxOf(still.current)
    if (state !== 'ready' || phase !== 'start' || !box) return
    if (!acted.current) table.current?.place(EXAMPLE.fen)
    table.current?.stand(shot(), box)
    if (acted.current) return
    const t = setTimeout(() => {
      acted.current = true
      setActing(true)
      const [from, to] = ends(EXAMPLE.take)
      setTimeout(() => table.current?.act({ from, to, aside: narrow() ? [1.3, -5.1] : innerHeight < 640 ? [-10, 3] : innerHeight < innerWidth * .53 ? [-5.3, 2.9] : [-5.4, 2.35] }), 300)
    }, 700)
    return () => clearTimeout(t)
  }, [state, phase, size, table, boxOf])

  useEffect(() => {
    if (phase !== 'rising') return
    if (flat) { setPhase('ask'); return }
    if (state !== 'ready') { const t = setTimeout(() => setLate(true), 4000); return () => clearTimeout(t) }
    const box = boxOf(board.current)
    if (!table.current || !box) { setLate(true); return }
    let over = false
    table.current.place(before)
    void table.current.land('white', box, 1300).then(() => { if (!over) setPhase('ask') })
    return () => { over = true }
  }, [phase, flat, state, before, table, boxOf])

  useEffect(() => {
    if (phase !== 'ask' || flat) return
    const t = setTimeout(() => table.current?.bare(true), 180)
    return () => clearTimeout(t)
  }, [phase, flat, table])

  const seenSize = useRef(size)
  useEffect(() => {
    if (seenSize.current === size) return
    seenSize.current = size
    const box = boxOf(board.current)
    if (!box || flat) return
    if (phase === 'ask' || phase === 'shown') void table.current?.land('white', box, 1)
    else if (phase === 'end') showWon()
  })

  useEffect(() => {
    if (phase !== 'ask') return
    setMade(false)
    const t = setTimeout(() => setMade(true), BEFORE)
    return () => clearTimeout(t)
  }, [phase, scene])

  useEffect(() => {
    if (phase === 'ask') {
      askedAt.current = performance.now()
      let tries = 0
      const find = () => {
        const to = pieces.current
        to?.focus({ preventScroll: true })
        if ((!to || document.activeElement !== to) && tries++ < 40) t = setTimeout(find, 100)
      }
      let t = setTimeout(find, 0)
      return () => clearTimeout(t)
    }
    if (phase === 'shown') next.current?.focus({ preventScroll: true })
    if (phase === 'end') ending.current?.focus({ preventScroll: true })
  }, [phase, scene])

  function showWon() {
    const box = boxOf(canvas.current)
    if (!table.current || !box) return
    table.current.award(FOUND, narrow() ? 'far' : 'right')
    const { width: w, height: h } = box
    if (narrow()) table.current.look('white', { x: -w * .12, y: 52, width: w * 1.24, height: Math.max(w * .78, innerHeight * .4) - 64 }, { turn: 172, height: 30 })
    else if (innerHeight < 560) table.current.look('white', { x: w * .5, y: h * .16, width: w * .5, height: h * .8 }, { turn: 58, height: 25 })
    else table.current.look('white', { x: w * .33, y: h * .1, width: w * .655, height: h * .9 }, { turn: 58, height: 25 })
  }

  function answer(square: string | null) {
    if (phase !== 'ask' || turning) return
    if (performance.now() - askedAt.current < 350) return
    const result = judge(asked, square)
    answeredAt.current = performance.now()
    setMade(true)
    setShown({ ...result, fen, step: 0 })
    setRun(marked(run, result.right))
    setPhase('shown')
    if (result.plays) result.line.forEach((_, i) => later((i + .6) * (slideMs(200) + BEAT), () => setShown(a => a && { ...a, step: i + 1 })))
  }

  function onward() {
    if (performance.now() - answeredAt.current < 350) return
    timers.current.forEach(clearTimeout)
    const to = following(run)
    if (!run.again) setFirstTime(BOARDS.length - run.missed.length)
    if (!to) {
      setPhase('end')
      setShown(null)
      if (!flat) { table.current?.place(fen); table.current?.bare(false); showWon() }
      return
    }
    setTurning(true)
    later(130, () => { setShown(null); setRun(to); setScene(n => n + 1); setPhase('ask') })
    later(190, () => setTurning(false))
  }
  function again() {
    table.current?.award([])
    setRun(START)
    setScene(n => n + 1)
    setPhase('rising')
  }

  const played = shown ? shown.line.slice(0, shown.step) : []
  const now = !made ? before : played.length ? played.reduce(moved, fen) : fen
  const fell = shown?.plays ? taken(shown.fen, shown.line) : []
  const mineAt = (i: number) => i % 2 === 1
  const men = (mine: boolean) => fell.flatMap((type, i) => mineAt(i) === mine ? [{ type, i }] : [])
  const back = run.missed.length
  const head = shown ? shown.verdict : ['Does this move', 'hang a piece?']
  return (
    <section className={s.stage} data-phase={phase} data-acting={acting || undefined} data-flat={flat || undefined} aria-labelledby="hanging-title">
      <picture className={s.still}>
        <source media={PHONE} srcSet="/hanging/first-phone.webp" />
        {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
        <img ref={still} src="/hanging/first-1440.webp" srcSet="/hanging/first-1440.webp 1440w, /hanging/first-2880.webp 2880w" sizes="100vw" fetchPriority="high"
          onClick={() => phase === 'start' && setPhase('rising')}
          alt="A lamp-lit chess board on a wooden table. A black rook stands on c3, next to White’s queen." />
      </picture>
      <canvas ref={canvas} className={s.table} aria-hidden="true" />
      <div className={s.square} ref={square}>
        <div className={s.board} ref={board} data-turning={turning || undefined} style={side ? { width: side, height: side } : undefined} inert={phase !== 'ask'}>
          {near && side > 0 && (phase !== 'end' || flat) && (
            <div inert>
              <PlayBoard fen={now} orientation="white" lastMove={made && !played.length ? ends(move) : null} canMove={false} size={side} scene={scene} onMove={NOTHING} onAnnounce={NOTHING} />
            </div>
          )}
          {phase === 'ask' && !turning && <OwnPieces ref={pieces} fen={fen} onPress={answer} />}
          {shown && shown.line.length > 0 && !turning && (
            <Sight seen={sight(shown.fen, shown.line[0]!)}
              left={played.map((m, i) => ({ square: ends(m)[0], type: pieceOn(shown.fen, ends(m)[0]), white: mineAt(i) }))} />
          )}
        </div>
        {shown?.plays && !turning && (
          <div className={s.trade} aria-hidden="true">
            {[false, true].map(mine => men(mine).length > 0 && (
              <div key={String(mine)}>
                <p data-on={shown.step > (mine ? 1 : 0) || undefined}>{mine ? 'You take' : 'They take'}</p>
                <div>{men(mine).map(({ type, i }) => <Man key={i} type={type} white={!mine} className={shown.step > i ? s.fell : s.stands} />)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className={s.words}>
        <div className={s.intro} data-gone={phase !== 'start' || undefined}>
          {children}
          {phase === 'start' && <button type="button" className={s.press} onClick={() => setPhase('rising')}>Try seven real boards</button>}
        </div>
        {phase === 'end' ? (
          <div className={s.won}>
            <h2 ref={ending} tabIndex={-1}>{firstTime === BOARDS.length ? 'All seven, first time.' : firstTime ? `${firstTime} of ${BOARDS.length} right the first time.` : 'You found them all in the end.'}</h2>
            <p>Now find the pieces you leave hanging in your own games.</p>
            <GuestAnalysis tenOnly />
            <button type="button" className={s.quiet} onClick={again}>Play the seven again</button>
          </div>
        ) : phase !== 'start' && (
          <div className={s.ask}>
            <div className={s.say} data-asks={!shown || undefined} aria-live="polite">
              <p className={s.count}>{run.again ? `Again: ${run.at + 1} of ${run.queue.length}` : `Board ${run.at + 1} of ${BOARDS.length}`}</p>
              <h2>{head[0]} <span>{head[1]}</span></h2>
              <ol className={s.three}>
                {QUESTIONS.map((q, i) => (
                  <li key={q} data-lit={!shown || shown.asks === i + 1 || undefined}>
                    {q}
                    {shown?.asks === i + 1 && <p>{shown.says}</p>}
                  </li>
                ))}
              </ol>
              {!shown && <p>{`Your ${nameOn(fen, ends(move)[1])} goes to ${ends(move)[1]}. If a piece hangs, press\u00a0it.`}</p>}
            </div>
            {shown ? (
              <button ref={next} type="button" className={s.press} onClick={onward}>
                {run.at + 1 < run.queue.length ? 'Next board' : back ? `See the ${back === 1 ? 'one' : back} you missed` : 'Finish'}
              </button>
            ) : (
              <button type="button" className={`${s.press} ${s.none}`} onClick={() => answer(null)} disabled={phase !== 'ask'}>Nothing hangs</button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function pieceOn(fen: string, square: string): string {
  const row = fen.split(' ')[0]!.split('/')[8 - Number(square[1])]!.replace(/\d/g, n => '.'.repeat(Number(n)))
  return row[square.charCodeAt(0) - 97]!.toLowerCase()
}
