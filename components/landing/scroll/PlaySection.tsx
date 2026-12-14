'use client'

import { useEffect, useRef, useState } from 'react'
import story from './data/story.json'
import training from './data/training.json'
import s from './play.module.css'
import shared from './story.module.css'
import StaticBoard from './StaticBoard'
import { useOnScreen, useReducedMotion, useReducedFade } from './hooks'
import { ROOT_PLY } from './boardTimeline'

const blackClock = story.moves[ROOT_PLY - 2].clock
const whiteClock = story.moves[ROOT_PLY - 1].clock
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
const THINK = 4.2
const LOOP = 11
const moveNo = Number(training.fen.split(' ')[5])
const moverWhite = training.fen.split(' ')[1] === 'w'
const mover = moverWhite ? 'White' : 'Black'
const orientation = (training.orientation === 'black' ? 'black' : 'white') as 'white' | 'black'

export default function PlaySection() {
  const section = useRef<HTMLElement>(null)
  const on = useOnScreen(section)
  const reduced = useReducedMotion()
  const [t, setT] = useState(0)
  const t0 = useRef(0)
  useReducedFade(section, reduced)

  useEffect(() => {
    if (!on || reduced) return
    t0.current = performance.now() - t * 1000
    let raf = 0
    let last = -1
    const tick = (now: number) => {
      const next = ((now - t0.current) / 1000) % LOOP
      if (last < 0 || Math.abs(next - last) >= 0.05 || next < last) { last = next; setT(next) }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, reduced])

  const moved = t >= THINK
  const black = blackClock
  const white = whiteClock

  return (
    <section ref={section} className={s.play} data-section="play" aria-labelledby="play-title">
      <div className={s.playText}>
        <p className={s.soonTag} data-fade="">Coming soon</p>
        <h2 id="play-title" className={shared.folderTitle} data-fade="">Then take over from here.</h2>
        <p className={s.playLine} data-fade="">Play on from your own game against a human-like player at your opponent&apos;s rating, with the clocks as they were.</p>
      </div>
      <div className={s.playBoard} data-fade="">
        <div className={s.clock} data-running={moved || undefined} aria-hidden="true">
          <span>Human-like opponent, 1794{moved ? ', to move' : ''}</span>
          <b className={s.mono}>{fmt(white)}</b>
        </div>
        <div className={s.playFrame}>
          <StaticBoard
            fen={moved ? training.best.fen : training.fen}
            orientation={orientation}
            coords
            arrows={[{ from: training.best.from, to: training.best.to, kind: 'held' }]}
            className={s.playStatic}
            style={{ ['--draw' as string]: moved ? 1 : Math.max(0, Math.min(1, (t - THINK + 1.2) / 1)) }}
            label={`A position from one of the six games, before move ${moveNo}, from ${mover}'s side, ${mover} to move.`}
          />
        </div>
        <div className={s.clock} data-running={!moved || undefined} aria-hidden="true">
          <span>You, {mover}{moved ? '' : ', to move'}</span>
          <b className={s.mono}>{fmt(black)}</b>
        </div>
      </div>
    </section>
  )
}
