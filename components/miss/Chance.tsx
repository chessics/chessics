'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import GuestAnalysis from '@/components/landing/GuestAnalysis'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import { useTable } from '@/components/game-review/useTable'
import type { Shot } from '@/components/game-review/table'
import { prefersReducedMotion, slideMs } from '@/lib/motion'
import type { Answer } from '@/lib/review/chance'
import { POSITIONS, SAYS, costs, ends, gaveBack, play, really, sentences } from './positions'
import Bar from './Bar'
import Opened from './Opened'
import { shot } from './shots.json'
import s from './miss.module.css'

const PlayBoard = dynamic(() => import('@/components/play/PlayBoard'), { ssr: false })
const LOOK = { top: '/hanging/top.webp', frame: '/hanging/frame.webp' }
const WIDE = '(min-width: 861px) and (min-height: 561px)'
const WORD: Record<Answer, string> = { took: 'You took it.', miss: 'A miss.', blunder: 'A blunder.' }

const lines = (text: string) => sentences(text).flatMap((t, i) => [i ? ' ' : '', <span key={i}>{t}</span>])

type Phase = 'before' | 'ask' | 'shown' | 'open' | 'end'

export default function Chance({ children }: { children: React.ReactNode }) {
  const [near, setNear] = useState(false)
  const [wide, setWide] = useState(false)
  const { canvas, table, state, size, boxOf } = useTable(near && wide, LOOK)
  const [late, setLate] = useState(false)
  const [landed, setLanded] = useState(false)
  const [made, setMade] = useState(false)
  const [n, setN] = useState(0)
  const flat = near && (!wide || state === 'flat' || late)
  const plain = flat || n > 0
  const [phase, setPhase] = useState<Phase>('before')
  const [mine, setMine] = useState<string | null>(null)
  const [replied, setReplied] = useState(false)
  const [took, setTook] = useState(0)
  const [again, setAgain] = useState(false)
  const [side, setSide] = useState(0)
  const [said, setSaid] = useState('')
  const still = useRef<HTMLImageElement>(null)
  const square = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState<number>()
  const board = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const ending = useRef<HTMLHeadingElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const later = (ms: number, what: () => void) => { timers.current.push(setTimeout(what, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const p = POSITIONS[n]!

  useEffect(() => {
    if (near) return
    const go = () => { setWide(window.matchMedia(WIDE).matches); setNear(true); void import('@/components/play/PlayBoard'); void import('chessground') }
    let quiet: ReturnType<typeof setTimeout>
    const loaded = () => { quiet = setTimeout(go, 500) }
    if (document.readyState === 'complete') loaded()
    else window.addEventListener('load', loaded, { once: true })
    const signs = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const
    signs.forEach(e => window.addEventListener(e, go, { once: true, passive: true }))
    return () => { clearTimeout(quiet); window.removeEventListener('load', loaded); signs.forEach(e => window.removeEventListener(e, go)) }
  }, [near])

  useEffect(() => {
    const el = square.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setSide(Math.floor(el.clientWidth / 8) * 8))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!near || !wide || plain || phase !== 'before') return
    if (state !== 'ready') { const t = setTimeout(() => setLate(true), 4500); return () => clearTimeout(t) }
    const from = boxOf(still.current), to = boxOf(board.current)
    if (!table.current || !from || !to) { setLate(true); return }
    let over = false
    const waits: ReturnType<typeof setTimeout>[] = []
    table.current.place(POSITIONS[0]!.before)
    table.current.stand(shot as unknown as Shot, from)
    setLanded(true)
    waits.push(setTimeout(() => {
      const [a, b] = ends(POSITIONS[0]!.gift)
      const ms = table.current?.step(a, b) ?? 0
      waits.push(setTimeout(() => setMade(true), ms))
      waits.push(setTimeout(() => void table.current?.land('white', to, 1250).then(() => { if (!over) setPhase('ask') }), ms + 480))
    }, 620))
    return () => { over = true; waits.forEach(clearTimeout) }
  }, [near, wide, plain, state, phase, size, table, boxOf])

  useEffect(() => {
    if (!plain || phase !== 'before' || !side) return
    let go: ReturnType<typeof setTimeout>
    const ready = setInterval(() => {
      if (!board.current?.querySelector('[data-play-board] piece')) return
      clearInterval(ready)
      go = setTimeout(() => setPhase('ask'), prefersReducedMotion() ? 0 : 650)
    }, 60)
    return () => { clearInterval(ready); clearTimeout(go) }
  }, [plain, phase, side, n])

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
    if (box && !flat && (n > 0 || phase !== 'before')) void table.current?.land('white', box, 1)
  })

  const keys = useRef(false)
  useEffect(() => {
    const key = () => { keys.current = true }, hand = () => { keys.current = false }
    window.addEventListener('keydown', key, true)
    window.addEventListener('pointerdown', hand, true)
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', hand, true) }
  }, [])
  useEffect(() => {
    if (phase === 'open' && !wide) next.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    if (!keys.current) return
    if (phase === 'open') next.current?.focus({ preventScroll: true })
    if (phase === 'end') ending.current?.focus({ preventScroll: true })
    if (phase !== 'ask' || (n === 0 && !again)) return
    const t = setTimeout(() => board.current?.querySelector<HTMLElement>('[data-play-board]')?.focus({ preventScroll: true }), slideMs(200) + 80)
    return () => clearTimeout(t)
  }, [phase, n, wide, again])

  function answer(uci: string) {
    const found = p.moves[uci] ?? p.moves[uci.slice(0, 4)]
    if (!found) return
    setMine(uci)
    if (!wide && n === 0 && !again) setTall(words.current?.offsetHeight)
    setPhase('shown')
    if (found[0] === 'took' && !again) setTook(t => t + 1)
    setAgain(true)
    const blundered = found[0] === 'blunder'
    if (blundered) later(slideMs(200) + 480, () => setReplied(true))
    later(slideMs(200) + (blundered ? 1700 : 1150), () => { setReplied(false); setPhase('open') })
  }
  function retry() {
    if (verdict === 'took') return answer(p.played)
    setMine(null)
    setPhase('ask')
  }
  function onward() {
    timers.current.forEach(clearTimeout)
    if (!wide) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    if (n + 1 === POSITIONS.length) return setPhase('end')
    setMine(null)
    setAgain(false)
    setN(n + 1)
    setMade(false)
    setPhase('before')
  }

  const verdict = mine ? p.moves[mine]![0] : null
  const open = phase === 'open' || phase === 'end'
  const after = mine && (phase === 'shown' || verdict === 'took') ? play(p.fen, mine).after : null
  const now = phase === 'before' && !made ? p.before : after ? replied ? play(after, p.moves[mine!]![2]).after : after : p.fen
  const last = phase === 'ask' ? ends(p.gift) : replied ? ends(p.moves[mine!]![2]) : after ? ends(mine!) : null
  const [was, then] = sentences(SAYS[n]!.miss), [move, ...rest] = was!.split(/(?=[ ,])/)
  return (
    <section className={s.stage} data-phase={phase} data-flat={flat || undefined} data-plain={plain || undefined} data-landed={landed || undefined} aria-labelledby="miss-title">
      <div className={s.still}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
        <img ref={still} src="/miss/first-1440.webp" srcSet="/miss/first-1440.webp 1440w, /miss/first-2880.webp 2880w" sizes="(max-width: 860px) 1px, 100vw" fetchPriority="high" alt="" />
      </div>
      <canvas ref={canvas} className={s.table} aria-hidden="true" />

      <div className={s.words} ref={words} style={{ ['--tall' as string]: tall ? `${tall}px` : undefined }}>
        <div className={s.intro} data-gone={n > 0 || again ? true : undefined}>{children}</div>
        {phase === 'end' ? (
          <div className={s.end}>
            <h2 ref={ending} tabIndex={-1}>{took ? took === POSITIONS.length ? 'You took both chances.' : 'You took one chance and let one go.' : 'You let both chances go.'}</h2>
            <p>{took ? 'The players in these games took neither.' : 'So did the players in these games.'} The free review marks the misses in a game of yours.</p>
            <GuestAnalysis oneOnly />
          </div>
        ) : verdict ? (
          <div className={s.say} data-answer={verdict} aria-live="polite">
            <h2>{WORD[verdict]}</h2>
            {verdict === 'blunder' && <p>{lines(`${costs(n, mine!)} You are worse off than before.`)}</p>}
            <p>{verdict === 'took' ? lines(SAYS[n]!.took) : <><span><b>{move}</b>{rest.join('')}</span>{then && <> <span>{then}</span></>}</>}</p>
            {verdict === 'miss' && <p>{lines(gaveBack(p, mine!))}</p>}
            <p className={s.real}>{lines(really(p, mine!))}</p>
          </div>
        ) : (
          <p className={s.turn} aria-live="polite">{again ? <b>Play any move and watch your chances.</b> : phase === 'before' && !made ? <><b>Black is about to blunder.</b> <b>Then it is your move.</b></> : <><b>Black has just blundered.</b> <b>You are White. Your move.</b></>}</p>
        )}
      </div>

      <div className={s.square} ref={square}>
        <div className={s.board} ref={board} style={side ? { width: side, height: side } : undefined} inert={phase !== 'ask' && !open}>
          {phase === 'before' && n === 0 && <StaticBoard fen={p.before} className={s.first} />}
          {near && side > 0 && (
            <PlayBoard fen={now} orientation="white" lastMove={last} canMove={phase === 'ask'} size={side} scene={n} onMove={uci => phase === 'ask' && answer(uci)} onAnnounce={setSaid} />
          )}
          {open && verdict !== 'took' && <Opened p={p} mine={mine!} />}
        </div>
        <Bar p={p} before={phase === 'before'} mine={phase === 'ask' ? null : mine} />
      </div>
      {phase !== 'end' && (
        <div className={s.foot} data-on={open || undefined}>
          <button ref={next} type="button" className={s.press} onClick={onward} disabled={!open}>{n + 1 === POSITIONS.length ? 'Finish' : 'Next position'}</button>
          <button type="button" className={s.retry} onClick={retry} disabled={!open}>{verdict === 'took' ? 'See the miss' : 'Try another move'}</button>
        </div>
      )}
      <p className="sr-only" role="status">{said}</p>
    </section>
  )
}
