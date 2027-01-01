'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Chess } from 'chess.js'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import { prefersReducedMotion } from '@/lib/motion'
import { sight } from './boards'
import { LINES, type Line } from './openings'
import Sight from './Sight'
import s from './hanging.module.css'

const ChessBoard = dynamic(() => import('@/components/workbench/ChessBoard'), { ssr: false })
const BEAT = 1050

function trades({ moves, trade }: Line) {
  const game = new Chess()
  const all = moves.split(' ').map(san => game.move(san))
  const first = all[trade]!
  const seen = sight(first.before, first.from + first.to)
  const chain = all.slice(trade).findIndex(m => m.to !== first.to)
  return { seen, went: all.slice(trade, chain < 0 ? undefined : trade + chain).map(m => ({ square: m.from as string, type: m.piece as string, white: m.color === 'w' })) }
}
function steps(moves: string) {
  const game = new Chess()
  return [{ fen: game.fen(), last: null as [string, string] | null }, ...moves.split(' ').map(san => {
    const m = game.move(san)
    return { fen: m.after, last: [m.from, m.to] as [string, string] }
  })]
}

export default function Lines() {
  const all = useMemo(() => LINES.map(l => steps(l.moves)), [])
  const drawn = useMemo(() => LINES.map(trades), [])
  const boxes = useRef<Array<HTMLLIElement | null>>([])
  const [near, setNear] = useState(false)
  const [at, setAt] = useState(() => all.map(a => a.length - 1))
  const [waiting, setWaiting] = useState<number[]>([])
  const playing = waiting[0]

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const still = prefersReducedMotion()
    const soon = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return
      soon.disconnect()
      setNear(true)
      if (!still) setAt(LINES.map(l => l.from))
    }, { rootMargin: '60%' })
    const now = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return
      now.unobserve(e.target)
      const i = boxes.current.indexOf(e.target as HTMLLIElement)
      if (!still) setWaiting(w => w.includes(i) ? w : [...w, i].sort((a, b) => a - b))
    }), { threshold: .7 })
    boxes.current.forEach(b => { if (b) { soon.observe(b); now.observe(b) } })
    return () => { soon.disconnect(); now.disconnect() }
  }, [])
  const ply = playing === undefined ? 0 : at[playing]!
  useEffect(() => {
    if (playing === undefined) return
    if (ply >= all[playing]!.length - 1) { const t = setTimeout(() => setWaiting(w => w.slice(1)), 700); return () => clearTimeout(t) }
    const t = setTimeout(() => setAt(a => a.map((n, i) => i === playing ? n + 1 : n)), BEAT)
    return () => clearTimeout(t)
  }, [playing, ply, all])
  const replay = (i: number) => {
    setNear(true)
    setAt(a => a.map((n, k) => k === i ? LINES[i]!.from : k === playing ? all[k]!.length - 1 : n))
    setWaiting([i])
  }

  return (
    <ol className={s.lines}>
      {LINES.map((l, i) => {
        const now = all[i]![at[i]!]!
        return (
          <li key={l.title} className={s.line} ref={el => { boxes.current[i] = el }}>
            <div className={s.face}>
              {near ? <ChessBoard fen={now.fen} lastMove={now.last} size="100%" pace={320} viewOnly /> : <StaticBoard fen={now.fen} label={`${l.title}: the position after ${l.moves}`} />}
              {at[i]! > l.trade && <Sight seen={drawn[i]!.seen} left={drawn[i]!.went.slice(0, at[i]! - l.trade)} />}
            </div>
            <h3>{l.title}</h3>
            <p>{l.says}</p>
            <button type="button" className={s.replay} onClick={() => replay(i)} aria-label={`Play the moves again: ${l.title}`}>Play the moves again</button>
          </li>
        )
      })}
    </ol>
  )
}
