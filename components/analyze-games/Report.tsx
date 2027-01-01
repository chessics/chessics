'use client'

import { useState, type CSSProperties } from 'react'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import groups from './report.json'
import seats from './seats.json'
import s from './report.module.css'

export interface Resting { fen: string; side: 'white' | 'black' }

export default function Report({ title, games }: { title: string; games: Resting[] }) {
  const [at, setAt] = useState(0)
  return (
    <div className={s.sheet}>
      <div className={s.inner}>
        <div className={s.top}>
          <h2 id="report-title">This player’s report says “{title.replace(' ', '\u00a0')}”</h2>
          <div className={s.groups} role="group" aria-label="Mistakes in these 10 games">
            {groups.map((g, i) => (
              <button key={g.label} type="button" aria-pressed={at === i} onClick={() => setAt(i)}>
                <span>{g.label}</span> <span>{g.n} {g.n === 1 ? 'game' : 'games'}</span>
              </button>
            ))}
          </div>
        </div>
        <ol className={s.games} data-lit={groups[at]!.n}>
          {games.map((game, i) => {
            const mine = groups.map((g) => g.boards.find((b) => b.game === i + 1))
            const lit = mine[at], [column, row] = seats[i]!
            return (
              <li key={i} data-on={lit ? '' : undefined} style={{ '--column': column! + 1, '--row': 2 - row! } as CSSProperties}>
                <div className={s.boards}>
                  <StaticBoard fen={game.fen} orientation={game.side} className={s.board} style={{ opacity: lit ? 0 : undefined }} />
                  {mine.map((b, k) => b && <StaticBoard key={k} fen={b.fen} orientation={game.side} highlight={b.to} className={s.board} style={{ opacity: k === at ? 1 : 0 }} label={k === at ? `Game ${i + 1}. ${b.move}. ${b.says}` : undefined} />)}
                </div>
                {lit && <p><strong>{lit.move}</strong> {lit.says}</p>}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
