'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { PathProps } from '@/lib/course/props'
import type { CourseGame } from '@/lib/course/course'
import { Board, caption, GamesStrip, plural, resultWord, shortDate } from './shared'
import './course.css'

const REPLAY_MS = 2600

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

export default function CoursePath({ path, base = '/course' }: { path: PathProps; base?: string }) {
  const { current } = path
  return (
    <div className="course-root" data-testid="course-path">
      <div className="course-head course-rise" style={{ ['--i' as string]: 0 }}>
        <div className="course-eyebrow">Course</div>
        <h1>Your path</h1>
        <p>One habit at a time, the costliest first. Your own games fill each chapter.</p>
      </div>
      {path.games === 0 ? (
        <p className="course-say" style={{ marginTop: 28 }}>
          Chapters are built from your analysed games. <Link href="/games">Analyze some games</Link> to start.
        </p>
      ) : (
        <ol className="course-path">
          {path.chapters.map((c, i) =>
            current && c.n === current.n ? (
              <li key={c.slug} className="course-node is-current course-rise" style={{ ['--i' as string]: i + 1 }}>
                <span className="course-dot" aria-hidden="true">
                  {c.n}
                </span>
                <div className="course-eyebrow" style={{ paddingTop: 10 }}>
                  Chapter {c.n} · Work on this now
                </div>
                <CurrentCard current={current} games={path.games} base={base} />
              </li>
            ) : (
              <li key={c.slug} className={`course-node course-rise${c.open ? '' : ' is-closed'}`} style={{ ['--i' as string]: i + 1 }}>
                <span className="course-dot" aria-hidden="true">
                  {c.n}
                </span>
                <div className="course-row">
                  {c.open ? (
                    <Link className="course-t" href={`${base}/${c.slug}`}>
                      <span className="course-sr">Chapter {c.n}: </span>
                      {c.title}
                    </Link>
                  ) : (
                    <span className="course-t">
                      <span className="course-sr">Chapter {c.n}: </span>
                      {c.title}
                    </span>
                  )}
                  <span className="course-s">{c.open ? plural(c.games, 'game') : `${c.count} so far`}</span>
                </div>
                <div className="course-sub">
                  {c.open ? c.short : (
                    <>
                      Not a habit in your games yet. <Link href="/games">Analyze more games</Link>
                    </>
                  )}
                </div>
              </li>
            )
          )}
        </ol>
      )}
    </div>
  )
}

function CurrentCard({ current, games, base }: { current: NonNullable<PathProps['current']>; games: number; base: string }) {
  const reduced = useReducedMotion()
  const [paused, setPaused] = useState(false)
  const [k, setK] = useState(0)
  const stopped = paused || reduced
  useEffect(() => {
    if (stopped || current.replay.length < 2) return
    const t = window.setInterval(() => setK(n => (n + 1) % current.replay.length), REPLAY_MS)
    return () => window.clearInterval(t)
  }, [stopped, current.replay.length])
  const b = current.replay[k]
  return (
    <section className="course-card" aria-labelledby="course-current-title">
      <div>
        <h2 id="course-current-title">{current.title}</h2>
        <p className="course-claim">{current.short}</p>
        <Link className="course-btn course-btn-primary" href={`${base}/${current.slug}`}>
          Start chapter {current.n}
        </Link>
        <p className="course-steps-line">See it, learn it, practise, then prove it in your games.</p>
        <div className="course-evidence">
          <div className="course-tally">
            <b className="course-num">{current.games}</b>of your {games} analysed games, oldest to newest
          </div>
          <GamesStrip timeline={current.timeline} current={b ? current.replayCells[k] : -1} />
          <details className="course-door">
            <summary>Which games</summary>
            <ul>
              {current.door.map((d, i) => (
                <li key={i}>
                  {d.link && d.gameId ? (
                    <a href={`/games/${d.gameId}/review`}>{doorLine(d)}</a>
                  ) : (
                    <span>{`${resultWord(d.result)}: a position to try in the course`}</span>
                  )}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
      {b && (
        <div className="course-replay">
          <Board
            fen={b.fen}
            color={b.color}
            lift
            lastMove={b.lastMove}
            shapes={[{ orig: b.from, dest: b.to, brush: 'mistake' }]}
            label={`Position before ${b.moveNumber}${b.san}, from ${b.color}'s side. The arrow is your move.`}
          />
          <div className="course-capline">
            <div className="course-cap">{caption(b)}</div>
            {!reduced && current.replay.length > 1 && (
              <button className="course-pause" aria-pressed={paused} aria-label={paused ? 'Play the replay' : 'Pause the replay'} onClick={() => setPaused(p => !p)}>
                {paused ? (
                  <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
                    <path d="M4 2 L12 7 L4 12 Z" fill="currentColor" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
                    <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                    <rect x="8" y="2" width="3" height="10" fill="currentColor" />
                  </svg>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function doorLine(d: { result: CourseGame['result']; playedAt: string | null; moveNumber: string | null }): string {
  const date = shortDate(d.playedAt)
  return `${resultWord(d.result)}${date ? `, ${date}` : ''}${d.moveNumber ? `, move ${d.moveNumber.replace(/\.+$/, '')}` : ''}`
}
