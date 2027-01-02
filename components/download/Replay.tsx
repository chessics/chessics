'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import type { Played } from '@/lib/download/opera'
import { prefersReducedMotion } from '@/lib/motion'
import s from './download.module.css'

const EACH = 80

export default function Replay({ head, moves, men, end, label }: Played & { label: string }) {
  const board = useRef<HTMLDivElement>(null), [ply, setPly] = useState(moves.length)
  useEffect(() => {
    if (prefersReducedMotion()) return
    let frame = 0, now = moves.length, last = 0, seen = false
    const due = () => { const r = board.current!.getBoundingClientRect(), mid = (r.top + r.height / 2) / window.innerHeight; return Math.round(Math.min(1, Math.max(0, (.94 - mid) / .42)) * moves.length) }
    const run = (t: number) => {
      const to = due()
      if (t - last >= EACH && now !== to) { now += Math.sign(to - now); last = t; setPly(now) }
      frame = seen && now !== to ? requestAnimationFrame(run) : 0
    }
    const wake = () => { if (seen && !frame) frame = requestAnimationFrame(run) }
    const sight = new IntersectionObserver(([e]) => {
      seen = e!.isIntersecting
      if (!seen) { now = due(); setPly(now) }
      wake()
    }, { rootMargin: '10%' })
    sight.observe(board.current!)
    window.addEventListener('scroll', wake, { passive: true })
    return () => { cancelAnimationFrame(frame); sight.disconnect(); window.removeEventListener('scroll', wake) }
  }, [moves.length])
  const moved = ply ? men.find((m) => m.at[ply] !== m.at[ply - 1] && m.at[ply] !== -1) : undefined
  return (
    <div className={s.replay}>
      <div className={s.pgn}>
        {head.map((line) => <span key={line} className={s.tag}>{line}</span>)}
        <p>
          {moves.map((san, i) => <Fragment key={i}><span className={s.move} data-to={i >= ply || undefined}>{i % 2 ? '' : `${i / 2 + 1}. `}<span data-at={i === ply - 1 || undefined}>{san}</span></span>{i < moves.length - 1 ? ' ' : '\u00a0'}</Fragment>)}
          <span data-to={ply < moves.length || undefined}>{end}</span>
        </p>
      </div>
      <div ref={board} className={s.board} role="img" aria-label={label}>
        {moved && [moved.at[ply - 1]!, moved.at[ply]!].map((at, i) => <i key={i} className={s.lit} style={{ transform: `translate(${at % 8 * 100}%, ${Math.floor(at / 8) * 100}%)` }} />)}
        {men.map((m, i) => {
          const at = m.at[ply]!, on = at >= 0, where = on ? at : m.at.find((_, k) => m.at[k + 1] === -1)!
          return <i key={i} data-off={!on || undefined} style={{ transform: `translate(${where % 8 * 100}%, ${Math.floor(where / 8) * 100}%)`, backgroundPosition: `${m.piece / 11 * 100}% 0` }} />
        })}
      </div>
    </div>
  )
}
