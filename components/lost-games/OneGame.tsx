'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.cburnett.css'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import { withGround } from '@/lib/board/ground'
import { boardAnimation, prefersReducedMotion } from '@/lib/motion'
import { readGame, type Packed } from './games'
import { toForm } from './toForm'
import s from './one-game.module.css'

const SLIDE_MS = 420, BEAT_MS = 820
type Step = 'before' | 'find' | 'playing' | 'told'

const OneGame = forwardRef<HTMLElement, { game: Packed; of: number; onNext?: () => void }>(function OneGame({ game: packed, of, onNext }, ref) {
  const root = useRef<HTMLElement>(null)
  useImperativeHandle(ref, () => root.current!)
  const el = useRef<HTMLDivElement>(null)
  const ground = useRef<Api | null>(null)
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const [near, setNear] = useState(false)
  const [seen, setSeen] = useState(false)
  const [live, setLive] = useState(false)
  const [step, setStep] = useState<Step>('before')
  const [wrong, setWrong] = useState(false)
  const g = readGame(packed)
  const now = useRef(g)
  now.current = g

  const later = (ms: number, f: () => void) => { timers.current.push(setTimeout(f, prefersReducedMotion() ? 0 : ms)) }
  const still = () => { timers.current.forEach(clearTimeout); timers.current = [] }

  useEffect(() => {
    const at = (margin: string, threshold: number, f: () => void) => {
      const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { io.disconnect(); f() } }, { rootMargin: margin, threshold })
      io.observe(el.current!)
      return io
    }
    const a = at('100% 0px', 0, () => setNear(true)), b = at('0px', .6, () => setSeen(true))
    return () => { a.disconnect(); b.disconnect() }
  }, [])

  const mark = (uci: string, red: boolean) => new Map<Key, string>([[uci.slice(0, 2) as Key, red ? 'lost-by' : 'answer'], [uci.slice(2, 4) as Key, red ? 'lost-by' : 'answer']])

  const answer = useCallback((from = 0) => {
    const { line } = now.current
    still()
    setWrong(false)
    setStep('playing')
    ground.current?.set({ movable: { color: undefined }, selectable: { enabled: false } })
    ground.current?.cancelMove()
    if (from) ground.current?.set({ highlight: { custom: mark(line[0]!, false) } })
    line.slice(from).forEach((uci, i) => later(from || i ? BEAT_MS * (i + (from ? .7 : 0)) : 0, () => {
      ground.current?.move(uci.slice(0, 2) as Key, uci.slice(2, 4) as Key)
      ground.current?.set({ highlight: { custom: mark(uci, false) } })
    }))
    later(BEAT_MS * Math.max(0, line.length - 1 - (from ? .3 : 0)) + SLIDE_MS, () => setStep('told'))
  }, [])

  const tried = useCallback((orig: Key, dest: Key) => {
    const { line, loser } = now.current
    if (orig + dest === line[0]) return answer(1)
    setWrong(true)
    later(160, () => { ground.current?.set({ fen: now.current.after, turnColor: loser === 'white' ? 'black' : 'white' }) })
  }, [answer])

  useEffect(() => {
    if (!near) return
    let gone = false
    withGround(({ Chessground }) => {
      if (gone || !el.current) return
      const { fen, winner } = now.current
      ground.current = Chessground(el.current, {
        fen, orientation: winner, coordinates: true, animation: boardAnimation(SLIDE_MS),
        movable: { free: true, color: undefined, showDests: false, events: { after: (o, d) => tried(o, d) } },
        premovable: { enabled: false }, draggable: { showGhost: true }, highlight: { lastMove: false, check: false }, drawable: { enabled: false },
      })
      setLive(true)
    })
    return () => { gone = true; still(); ground.current?.destroy(); ground.current = null }
  }, [near, tried])

  useEffect(() => {
    if (!live || !seen) return
    const { fen, blunder, winner } = now.current
    still()
    setWrong(false)
    setStep('before')
    ground.current?.set({ animation: { enabled: false } })
    ground.current?.set({ fen, orientation: winner, movable: { color: undefined }, highlight: { custom: new Map() } })
    ground.current?.set({ animation: boardAnimation(SLIDE_MS) })
    later(900, () => {
      ground.current?.move(blunder.slice(0, 2) as Key, blunder.slice(2, 4) as Key)
      ground.current?.set({ turnColor: winner, movable: { color: winner }, selectable: { enabled: true }, highlight: { custom: mark(blunder, true) } })
      setStep('find')
    })
    return still
  }, [live, seen, packed])

  const Winner = g.winner === 'white' ? 'White' : 'Black', Loser = g.winner === 'white' ? 'Black' : 'White'
  return (
    <section ref={root} className={s.game} aria-labelledby="game-title" data-step={step}>
      <div className={s.side}>
        <i className={s.bar} aria-hidden="true" style={{ '--won': step === 'before' ? g.before : g.now } as React.CSSProperties} data-up={g.winner} />
        <div className={s.board} data-board="" role="group" aria-label={`The board after ${g.blunderName}, with ${Winner} to move.`}>
          {!live && <StaticBoard fen={g.fen} orientation={g.winner} className={s.stillBoard} />}
          <div ref={el} className={s.live} />
        </div>
      </div>
      <div className={s.words}>
        <h2 id="game-title" tabIndex={-1}><span>{g.blunderName}</span> lost this game</h2>
        <p>One of the {of} red kings. {Loser} was rated {g.rating}{g.spent === null ? '.' : ` and took ${g.spent === 0 ? 'under a second' : g.spent === 1 ? '1 second' : `${g.spent} seconds`} on it.`}</p>
        <p className={s.say} role="status">{step === 'told' ? <><b>{g.replyName}</b> {g.lost}</> : wrong ? `Not that one. Find ${Winner}’s reply.` : `Find ${Winner}’s reply.`}</p>
        <div className={s.act}>
          {step === 'told' && onNext
            ? <button type="button" onClick={onNext}>Next game</button>
            : <button type="button" disabled={step === 'playing' || !live} onClick={() => answer()}>Show the reply</button>}
          <a href="#your-games" onClick={toForm} data-shown={step === 'told' || undefined}>Check your own games</a>
        </div>
      </div>
    </section>
  )
})
export default OneGame
